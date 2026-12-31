"""Stream chat over the same validated provider mappings as ordinary requests."""
import asyncio
import json
from time import monotonic

import httpx

from src.llm.ai_inference_service import AiInferenceService
from src.llm.routed_client import RoutedClient, _request
from src.prompts.prompt_templates import build_study_answer_prompt

MARKER = "\n[[NEXT]]"


def event(**data):
    return json.dumps(data, ensure_ascii=False) + "\n"


async def provider_text(target, prompt, budget, usage):
    endpoint, options = await asyncio.to_thread(_request, target, prompt)
    original = endpoint
    body = options["json"]
    original_body = body.copy()
    if endpoint.endswith(("/chat/completions", "/messages", "/responses")):
        body["stream"] = True
    elif endpoint.endswith(":generateContent"):
        endpoint = endpoint.removesuffix(":generateContent") + ":streamGenerateContent?alt=sse"

    async with httpx.AsyncClient(timeout=budget, trust_env=False) as client:
        async with client.stream("POST", endpoint, **options) as response:
            if response.status_code in (400, 404, 422) and (original != endpoint or original_body != body):
                # Some compatible endpoints only implement the configured JSON request.
                options["json"] = original_body
                fallback = await client.post(original, **options)
                fallback.raise_for_status()
                text, _, metrics = target.response.extract(fallback.json())
                if metrics:
                    usage.update(metrics, estimated=False)
                yield text
                return
            response.raise_for_status()
            if "text/event-stream" not in response.headers.get("content-type", ""):
                text, _, metrics = target.response.extract(json.loads(await response.aread()))
                if metrics:
                    usage.update(metrics, estimated=False)
                yield text
                return

            complete = False
            async for line in response.aiter_lines():
                if not line.startswith("data:"):
                    continue
                raw = line[5:].strip()
                if raw == "[DONE]":
                    complete = True
                    break
                data = json.loads(raw)
                kind = data.get("type")
                if "error" in data or kind in ("response.failed", "response.incomplete"):
                    raise ValueError("Provider stream failed")
                if kind in ("message_stop", "response.completed"):
                    complete = True
                if kind == "response.output_text.delta":
                    yield data["delta"]
                if kind == "content_block_delta":
                    yield data["delta"].get("text", "")
                if data.get("choices"):
                    choice = data["choices"][0]
                    yield choice.get("delta", {}).get("content") or ""
                    complete |= choice.get("finish_reason") == "stop"
                if data.get("candidates"):
                    candidate = data["candidates"][0]
                    for part in candidate.get("content", {}).get("parts", []):
                        if not part.get("thought"):
                            yield part.get("text", "")
                    complete |= candidate.get("finishReason") == "STOP"
            if not complete:
                raise ValueError("Interrupted stream")


async def chat_events(payload, targets):
    docs = payload.context_documents
    if not docs:
        answer, mock, usage = AiInferenceService().answer(payload.message, docs, payload.custom_prompt)
        yield event(answer=answer, used_mock_ai=mock, usage=usage)
        return

    prompt = build_study_answer_prompt(payload.message, docs, payload.custom_prompt)
    prompt += ("\nAfter your answer, on a new line write [[NEXT]] followed by a JSON array "
               "of two short relevant follow-up questions the student could ask in the same language.")
    deadline = monotonic() + 50
    for index, target in enumerate(targets):
        budget = (deadline - monotonic()) / (len(targets) - index)
        text = ""
        sent = 0
        usage = {}
        try:
            async with asyncio.timeout(budget):
                async for chunk in provider_text(target, prompt, budget, usage):
                    text += chunk
                    # Hold a possible split delimiter until it can be distinguished from prose.
                    boundary = text.find(MARKER)
                    end = boundary if boundary >= 0 else len(text) - len(MARKER)
                    if end > sent:
                        yield event(delta=text[sent:end])
                        sent = end
            answer, _, tail = text.partition(MARKER)
            if not answer.strip():
                raise ValueError("Empty answer")
            if sent < len(answer):
                yield event(delta=answer[sent:])
            try:
                suggestions = json.loads(tail)
                if isinstance(suggestions, list):
                    yield event(suggestions=[s.strip() for s in suggestions
                                             if isinstance(s, str) and 0 < len(s.strip()) <= 160][:3])
            except ValueError:
                pass
            if not usage:
                usage = RoutedClient.estimate_usage(target.provider, target.modelID, prompt, text)
            usage.update(provider=target.provider, model_name=target.modelID)
            yield event(answer=answer.strip(), used_mock_ai=False, usage=usage)
            return
        except Exception:
            # Never splice two providers' answers or expose upstream error bodies.
            if sent:
                break
    yield event(error="AI unavailable")
