from typing import List

from src.core.runtime_ai_config import get_runtime_ai_config
from src.llm.routed_client import RoutedClient
from src.prompts.prompt_templates import build_study_answer_prompt, render_prompt
from src.schemas.chat import ContextDocument


class AiInferenceService:
    """Study tasks share the model templates supplied for this request."""

    def __init__(self):
        self.router: RoutedClient | None = get_runtime_ai_config().get("router")

    def answer(self, question: str, hits: List[ContextDocument], custom_prompt: str | None = None) -> tuple[str, bool, dict]:
        if not hits:
            answer = "I could not find a document summary in the database that matches this question. Please select a more specific subject or upload/summarize a related document first."
            return answer, False, RoutedClient.estimate_usage(provider="local", model_name="local", prompt=question, answer=answer)

        prompt = build_study_answer_prompt(question, hits, custom_prompt)

        if self.router is None:
            answer = self._answer_from_database_context(question, hits)
            return answer, True, RoutedClient.estimate_usage(provider="mock", model_name="mock", prompt=prompt, answer=answer)

        try:
            result = self.router.generate(prompt)
            return result.text, False, result.usage
        except Exception as exc:
            answer = self._answer_from_database_context(question, hits, exc)
            return answer, True, RoutedClient.estimate_usage(provider="local", model_name="database-context", prompt=prompt, answer=answer)

    def translate_query(self, message: str, custom_prompt: str) -> tuple[str, bool, dict]:
        prompt = render_prompt(custom_prompt, message=message)
        if self.router is None:
            return message, True, RoutedClient.estimate_usage(provider="mock", model_name="mock", prompt=prompt, answer=message)
        try:
            result = self.router.generate(prompt)
            translated = result.text.strip().strip('"').strip()
            return translated or message, False, result.usage
        except Exception:
            return message, True, RoutedClient.estimate_usage(provider="local", model_name="translation-fallback", prompt=prompt, answer=message)

    def _answer_from_database_context(
        self,
        question: str,
        hits: List[ContextDocument],
        ai_error: Exception | None = None,
    ) -> str:
        excerpts = "\n\n".join(
            f"Based on {hit.document_name}:\n\n{hit.summary_content[:700]}" for hit in hits
        )
        note = ""
        if ai_error:
            note = f"\n\nNote: {self._database_fallback_note(ai_error)}"

        return excerpts + note

    def _database_fallback_note(self, ai_error: Exception) -> str:
        status = getattr(ai_error, "status_code", None)
        if status == 429:
            return "The AI rate limit was reached. These excerpts come from saved summaries."
        if status in (401, 403):
            return "The AI provider denied access. These excerpts come from saved summaries."
        return "The AI service is unavailable. These excerpts come from saved summaries."

    def generate(self, prompt: str) -> tuple[str, bool]:
        """Generate text from prompt using LLM with failover.
        Returns tuple of (response_text, is_mock_ai).
        """
        if self.router is None:
            return "Mock AI response generated for document summary.", True
        try:
            result = self.router.generate(prompt)
            return result.text.strip(), False
        except Exception as e:
            return f"Summary generated from fallback: {e}", True

    def moderate_document(
        self,
        title: str,
        summary_text: str | None,
        subject_name: str,
        subject_code: str,
        subject_description: str | None,
        custom_prompt: str,
    ) -> tuple[float, str, str, bool]:
        """Evaluate document relevance to its subject via LLM.
        Returns (relevance_score 0-100, ai_reasoning, recommendation, used_mock_ai).
        """

        prompt = render_prompt(custom_prompt, title=title, summary_text=(summary_text or "")[:2000],
                               subject_name=subject_name, subject_code=subject_code,
                               subject_description=subject_description or "")

        if self.router is None:
            return 75.0, "Demo mode - cannot evaluate document relevance.", "PENDING_HUMAN", True

        try:
            result = self.router.generate(prompt)
            import json as _json
            text = result.text.strip()
            json_start = text.find("{")
            json_end = text.rfind("}") + 1
            if json_start >= 0 and json_end > json_start:
                parsed = _json.loads(text[json_start:json_end])
                score = float(parsed.get("relevance_score", 50))
                score = max(0, min(100, score))
                reasoning = str(parsed.get("ai_reasoning", "No reasoning provided."))
                recommendation = str(parsed.get("recommendation", "PENDING_HUMAN"))
                if recommendation not in ("AUTO_APPROVED", "PENDING_HUMAN", "REJECTED"):
                    if score >= 80:
                        recommendation = "AUTO_APPROVED"
                    elif score >= 50:
                        recommendation = "PENDING_HUMAN"
                    else:
                        recommendation = "REJECTED"
                return score, reasoning, recommendation, False
            else:
                return 50.0, f"AI returned unparseable response: {text[:300]}", "PENDING_HUMAN", False
        except Exception as exc:
            return 50.0, f"AI moderation error: {str(exc)[:300]}", "PENDING_HUMAN", True
