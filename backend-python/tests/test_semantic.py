import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient
from main import app, settings
from src.api.semantic import MODEL, encoder


class SemanticTest(unittest.TestCase):
    def test_private_route(self):
        with patch.object(settings, "internal_api_key", "internal-test"), TestClient(app) as client:
            response = client.post("/internal/v2/semantic", json={"query": "q", "texts": ["a"]})
            self.assertEqual(response.status_code, 401)
            response = client.post("/internal/v2/semantic", headers={"X-Internal-API-Key": "internal-test"},
                                   json={"query": "q", "texts": ["a"] * 33})
            self.assertEqual(response.status_code, 422)

    @unittest.skipUnless((MODEL / "model_quantized.onnx").is_file(), "Run npm ci --prefix models")
    def test_real_multilingual_retrieval(self):
        texts = [
            "Evaporation turns liquid water into vapor when heat is applied.",
            "Higher interest rates can reduce inflation by slowing consumer spending.",
            "Solar panels convert sunlight into electrical energy.",
            "Photosynthesis enables plants to produce sugar using light.",
            "Method overriding in Java allows dynamic dispatch of different implementations at runtime.",
        ]
        cases = [
            ("Vì sao nước phơi nắng lại cạn dần?", 0),
            ("Làm thế nào để kiềm chế giá cả bằng chính sách tiền tệ?", 1),
            ("How does a photovoltaic cell work?", 2),
            ("Cây tạo thức ăn nhờ ánh sáng như thế nào?", 3),
            ("Đa hình trong Java", 4),
            ("水が蒸発する仕組み", 0),
        ]
        with patch.object(settings, "internal_api_key", "internal-test"), TestClient(app) as client:
            for question, expected in cases:
                with self.subTest(question=question):
                    response = client.post("/internal/v2/semantic", headers={"X-Internal-API-Key": "internal-test"},
                                           json={"query": question, "texts": texts})
                    self.assertEqual(response.status_code, 200)
                    scores = response.json()
                    self.assertEqual(scores.index(max(scores)), expected)
                    self.assertGreater(scores[expected], 0.778)
        with patch.object(encoder(), "encode", wraps=encoder().encode) as call:
            encoder().score("repeat", texts)
            self.assertEqual(call.call_count, 1)  # Only the new question needs inference.
            encoder().score("repeat", ["Revised passage"])
            self.assertEqual(call.call_count, 3)
