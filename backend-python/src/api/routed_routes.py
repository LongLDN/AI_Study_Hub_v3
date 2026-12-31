from time import monotonic

from fastapi import APIRouter, HTTPException, Request
from starlette.concurrency import run_in_threadpool
from starlette.responses import StreamingResponse
from src.llm.chat_stream import chat_events

from src.api.document_routes import moderate_document, summarize_document
from src.api.quiz_routes import generate_quiz
from src.api.routes import ask_chatbot, translate_query
from src.core.config import get_settings
from src.core.runtime_ai_config import reset_runtime_ai_config, set_runtime_ai_config
from src.llm.routed_client import InferenceError, RoutedClient, Target
from src.schemas.chat import ChatAskRequest, QueryTranslateRequest
from src.schemas.document import DocumentModerateRequest, DocumentSummarizeRequest
from src.schemas.quiz import QuizGenerateRequest

router = APIRouter()
TASKS = {
    "chat": (ChatAskRequest, ask_chatbot),
    "translate": (QueryTranslateRequest, translate_query),
    "summary": (DocumentSummarizeRequest, summarize_document),
    "moderation": (DocumentModerateRequest, moderate_document),
    "quiz": (QuizGenerateRequest, generate_quiz),
}


@router.post("/internal/v2/ai/{task}", include_in_schema=False)
async def routed_request(task: str, request: Request):
    # main.require_internal_api_key checks the header. Never run this endpoint in anonymous mode.
    if not get_settings().internal_api_key.strip():
        raise HTTPException(503, "Internal authentication is required.")
    if task not in TASKS and task != "test":
        raise HTTPException(404, "Unknown task.")
    try:
        body = await request.json()
        raw = body["runtime"]
        if not isinstance(raw, list) or not 1 <= len(raw) <= (1 if task == "test" else 3):
            raise ValueError
        targets = [Target.model_validate(item) for item in raw]
        template = body["input"]["custom_prompt"]
        if not isinstance(template, str) or not template.strip():
            raise ValueError
        payload = template if task == "test" else TASKS[task][0].model_validate(body["input"])
    except (ValueError, TypeError, KeyError):
        # Default Pydantic error details may include the raw credentials.
        raise HTTPException(422, "Invalid AI request or configuration.") from None
    if task == "chat" and body.get("stream") is True:
        return StreamingResponse(chat_events(payload, targets), media_type="application/x-ndjson")
    return await run_in_threadpool(_run, task, targets, payload)


def _run(task, targets, payload):
    client = RoutedClient(targets, quiz=task == "quiz")
    token = set_runtime_ai_config({"router": client})
    try:
        if task == "test":
            started = monotonic()
            try:
                client.generate(payload, connection_test=True)
                return {"valid": True, "reportedModelID": client.reported}
            except InferenceError as error:
                elapsed = monotonic() - started
                return {"valid": False, "message": f"{error} (AI service: {elapsed:.1f}s)"}

        try:
            result = TASKS[task][1](payload).model_dump()
        except InferenceError as error:
            if task != "quiz":
                raise
            if str(error).startswith("Provider HTTP 429"):
                raise HTTPException(429, "Quiz provider rate limit reached.") from None
            if "timed out" in str(error).lower() or "timeout" in str(error).lower():
                raise HTTPException(504, "Quiz generation timed out.") from None
            raise HTTPException(502, "Quiz provider unavailable.") from None
        if task in ("quiz", "summary") and result.get("used_mock_ai"):
            raise HTTPException(502, "Model did not return usable content.")
        if client.usage:
            result["usage"] = client.usage
        return result
    finally:
        reset_runtime_ai_config(token)
