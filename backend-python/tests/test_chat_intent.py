import unittest
from unittest.mock import patch
from fastapi.testclient import TestClient
from main import app, settings
from src.api.semantic import MODEL, classify, language


class ChatIntentTest(unittest.TestCase):
    def test_provider_messages_do_not_determine_status(self):
        from src.llm.ai_inference_service import AiInferenceService
        from src.llm.model_mapping import InferenceError

        service = AiInferenceService()
        self.assertIn("rate limit", service._database_fallback_note(InferenceError("busy", status_code=429)))
        self.assertIn("denied", service._database_fallback_note(InferenceError("busy", status_code=401)))
        self.assertIn("unavailable", service._database_fallback_note(ValueError("401 quota")))

    def test_private_route_and_fallback(self):
        with patch.object(settings, "internal_api_key", "test"), TestClient(app) as client:
            url = "/internal/v2/chat-intent"
            data = {"query": "Tài liệu này thuộc môn học nào?"}
            self.assertEqual(client.post(url, json=data).status_code, 401)
            with patch("src.api.semantic.classify", side_effect=RuntimeError):
                response = client.post(url, json=data, headers={"X-Internal-API-Key": "test"})
                self.assertEqual(response.json(), {"language": "vi", "intent": "study"})
        self.assertEqual(language("123"), "und")

    @unittest.skipUnless((MODEL / "model_quantized.onnx").is_file(), "Run npm ci --prefix models")
    def test_intents(self):
        for intent, questions in {
            "study": ["Unit test là gì?", "Explain how to test my Java code", "quiz me on Java",
                      "What does this document say about testing?", "Hãy tạo 10 câu trắc nghiệm",
                      "Tóm tắt tài liệu môn lập trình này", "What is a quiz?"],
            "document_subject": ["Mã môn của tài liệu là gì?", "Which class is this file for?"],
            "quiz_inventory": ["Có quiz môn NWC203c không?", "Does this course have practice tests?"]
        }.items():
            for question in questions:
                with self.subTest(question=question):
                    self.assertEqual(classify(question), intent)
