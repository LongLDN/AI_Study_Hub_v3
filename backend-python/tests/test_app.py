from fastapi.testclient import TestClient

from main import app
from src.llm.ai_inference_service import AiInferenceService
from src.prompts.prompt_templates import build_study_answer_prompt
from src.schemas.chat import ContextDocument


def test_health_check():
    client = TestClient(app)
    response = client.get("/health")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "ok"
    assert isinstance(data["llm_provider"], str)
    assert isinstance(data["llm_provider_order"], list)


def test_multi_file_context_and_offline_answer_include_every_document():
    files = [
        ContextDocument(document_id=i, document_name=f"Lesson {i}", summary_content=f"Topic {i}")
        for i in range(1, 5)
    ]
    prompt = build_study_answer_prompt("Compare", files, "{question}\n{context}")
    service = AiInferenceService()
    service.router = None
    answer, _, _ = service.answer("Compare", files, "{question}\n{context}")
    for file in files:
        assert file.document_name in prompt and file.summary_content in prompt
        assert file.document_name in answer and file.summary_content in answer
