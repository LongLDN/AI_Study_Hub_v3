"""Offline contract tests. The HTTP provider binds to loopback on an ephemeral port."""
import json
from concurrent.futures import ThreadPoolExecutor
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import threading
import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient

from main import app, settings
from src.llm.routed_client import Target, _destination, InferenceError


class Stub(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def do_POST(self):
        body = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        self.server.calls.append((self.path, self.headers, body))
        if body.get("stream") and body.get("model") == "json-only":
            self.send_error(400)
            return
        if body.get("stream") and body.get("model") in ("live", "interrupted"):
            self.send_response(200)
            self.send_header("Content-Type", "text/event-stream")
            self.end_headers()
            for chunk in ("Xin chào sinh viên", "!\n[[NE", 'XT]]["Ví dụ?"]'):
                data = {"choices": [{"delta": {"content": chunk}}]}
                self.wfile.write(("data: " + json.dumps(data) + "\n\n").encode())
            if body["model"] == "live":
                self.wfile.write(b"data: [DONE]\n\n")
            return
        if "contents" in body:
            data = {"candidates": [{"content": {"parts": [{"text": "OK"}]}}]}
        else:
            model = body["model"]
            if model in ("401", "429", "503"):
                self.send_error(int(model), "private-upstream-detail")
                return
            text = "" if model == "empty" else model + " answer"
            if "moderator" == model:
                text = json.dumps({"relevance_score": 84, "recommendation": "AUTO_APPROVED", "ai_reasoning": "ok"})
            if "exam" == model:
                text = json.dumps({"questions": [{"question": "A?", "options": ["a", "b"], "correct_answer": "a"}]})
            data = {"choices": [{"message": {"content": text}}], "model": model,
                    "usage": {"prompt_tokens": 2, "completion_tokens": 1, "total_tokens": 3}}
        if self.path == "/v1/infer":
            data = {"items": [{"value": "first "}, {"value": "second"}],
                    "meta": {"input": 8, "output": 3, "name": "team/alt"}}
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.end_headers()
        self.wfile.write(json.dumps(data).encode())


class TestRouting(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.stub = ThreadingHTTPServer(("127.0.0.1", 0), Stub)
        cls.url = "http://127.0.0.1:%s/v1" % cls.stub.server_port
        threading.Thread(target=cls.stub.serve_forever, daemon=True).start()
        cls.saved = settings.internal_api_key, settings.ai_local_base_urls
        settings.internal_api_key = "internal-test-only"
        settings.ai_local_base_urls = cls.url

    @classmethod
    def tearDownClass(cls):
        cls.stub.shutdown()
        cls.stub.server_close()
        settings.internal_api_key, settings.ai_local_base_urls = cls.saved

    def setUp(self):
        self.stub.calls = []

    def target(self, model):
        return dict(modelID=model, protocol="custom-json", provider="router", baseURL=self.url,
                    key="sample-" + model,
                    request={"path": "/chat/completions",
                             "headers": {"Authorization": "Bearer {secret:router}"},
                             "body": {"model": "{{model}}",
                                      "messages": [{"role": "user", "content": "{{prompt}}"}]}},
                    response={"text": "choices[0].message.content", "model": "model",
                              "promptTokens": "usage.prompt_tokens", "completionTokens": "usage.completion_tokens",
                              "totalTokens": "usage.total_tokens"})

    def call(self, task, targets, payload=None, header=True):
        headers = {"X-Internal-API-Key": "internal-test-only"} if header else {}
        with TestClient(app) as client:
            return client.post("/internal/v2/ai/" + task, headers=headers,
                               json={"runtime": targets, "input": {"custom_prompt": "DB {message} {context} {question} {document_text} {subject_name}", **(payload or {})}})

    def stream(self, model):
        with TestClient(app) as client:
            response = client.post("/internal/v2/ai/chat", headers={"X-Internal-API-Key": "internal-test-only"},
                                   json={"stream": True, "runtime": [self.target(model)],
                                         "input": {"message": "Hello", "custom_prompt": "{context} {question}",
                                                   "context_documents": [{"document_id": 1, "document_name": "Notes",
                                                                          "summary_content": "Lesson"}]}})
        self.assertEqual(response.status_code, 200)
        return [json.loads(line) for line in response.text.splitlines()]

    def test_chat_stream(self):
        events = self.stream("live")
        self.assertEqual("".join(item.get("delta", "") for item in events), "Xin chào sinh viên!")
        self.assertEqual(events[-2]["suggestions"], ["Ví dụ?"])
        self.assertEqual(events[-1]["answer"], "Xin chào sinh viên!")
        self.assertIn("error", self.stream("interrupted")[-1])
        self.assertEqual(self.stream("ordinary")[-1]["answer"], "ordinary answer")
        self.assertEqual(self.stream("json-only")[-1]["answer"], "json-only answer")

    def test_internal_only_and_safe_validation(self):
        target = self.target("one")
        self.assertEqual(self.call("test", [target], header=False).status_code, 401)
        response = self.call("test", [{**target, "protocol": "custom"}])
        self.assertEqual(response.status_code, 422)
        self.assertNotIn(target["key"], response.text)
        # Legacy auth field is rejected.
        legacy = self.call("test", [{**target, "auth": "bearer"}])
        self.assertEqual(legacy.status_code, 422)
        # Plaintext secret in Authorization header is rejected.
        raw_header = {**target, "request": {**target["request"], "headers": {"Authorization": "Bearer raw-key"}}}
        self.assertEqual(self.call("test", [raw_header]).status_code, 422)
        self.assertEqual(self.call("test", [target, target]).status_code, 422)
        self.assertFalse(self.stub.calls)

    def test_missing_template_never_selects_a_provider_default(self):
        for field in ("request", "response"):
            target = self.target("demo")
            del target[field]
            self.assertEqual(self.call("test", [target]).status_code, 422)
        self.assertFalse(self.stub.calls)

    def test_dynamic_provider_headers(self):
        target = self.target("ok")
        headers = target["request"]["headers"] = {"X-Vendor-Pass": "Custom {secret:router}", "X-Workspace": "campus"}
        self.assertTrue(self.call("test", [target]).json()["valid"])
        sent = self.stub.calls[0][1]
        self.assertEqual(sent["X-Vendor-Pass"], "Custom sample-ok")
        self.assertEqual(sent["X-Workspace"], "campus")
        for name in ("x-VENDOR-pass", "Content_Length", "X-Forwarded-Host", "Proxy-Connection",
                     "X-Access-Key", "invalid name"):
            target["request"]["headers"] = {**headers, name: "bad"}
            self.assertEqual(self.call("test", [target]).status_code, 422)
        for value in ("{secret:}", "{secret:other}", "abc\r\nInjected: yes", "{env:KEY}"):
            target["request"]["headers"] = {**headers, "X-Workspace": value}
            self.assertEqual(self.call("test", [target]).status_code, 422)
        self.assertEqual(len(self.stub.calls), 1)

    def test_probe_with_nested_template_and_custom_header(self):
        target = {**self.target("flash"), "systemPrompt": "Tutor",
                  "request": {"path": "/models/{{model}}:generateContent",
                              "headers": {"x-goog-api-key": "{secret:gemini}"},
                              "body": {
                                  "systemInstruction": {"parts": [{"text": "{{system}}"}]},
                                  "contents": [{"parts": [{"text": "{{prompt}}"}]}],
                                  "generationConfig": {"maxOutputTokens": 64}}},
                  "response": {"text": "candidates[0].content.parts[*].text"}}
        self.assertTrue(self.call("test", [target]).json()["valid"])
        path, headers, body = self.stub.calls[0]
        self.assertEqual(path, "/v1/models/flash:generateContent")
        self.assertEqual(headers["x-goog-api-key"], "sample-flash")
        self.assertEqual(body["generationConfig"]["maxOutputTokens"], 64)
        self.assertIn("systemInstruction", body)
        self.assertFalse(self.call("test", [self.target("empty")]).json()["valid"])
        self.assertEqual(len(self.stub.calls), 2)

    def test_fallback_policy(self):
        for code in ["429", "503", "401"]:
            self.stub.calls = []
            result = self.call("translate", [self.target(code), self.target("backup")], {"message": "query"})
            self.assertNotIn("private-upstream-detail", result.text)
            self.assertEqual(len(self.stub.calls), 1 if code == "401" else 2)
            self.assertEqual(result.json()["translated_query"], "query" if code == "401" else "backup answer")

    def test_all_tasks(self):
        reply = self.call("chat", [self.target("team/mini")], {
            "message": "Question?", "context_documents": [{"document_id": 1, "document_name": "sample",
                                                            "summary_content": "Context"}]})
        self.assertEqual(reply.json()["answer"], "team/mini answer")
        self.assertEqual(reply.json()["usage"]["total_tokens"], 3)
        self.assertEqual(self.stub.calls[0][0], "/v1/chat/completions")
        self.assertEqual(self.call("summary", [self.target("summary")], {"text": "A paragraph."}).json()["summary"],
                         "summary answer")
        self.assertEqual(self.call("moderation", [self.target("moderator")], {
            "document_id": 1, "title": "sample", "subject_name": "math", "subject_code": "M"}).json()["relevance_score"], 84)
        quiz = {"text": "A sufficiently long text."}
        self.assertTrue(self.call("quiz", [self.target("exam")], quiz).json()["questions"])
        self.assertEqual(self.call("quiz", [self.target("invalid")], quiz).status_code, 502)

    def test_quiz_budget_and_rate_limit(self):
        quiz = {"text": "A sufficiently long text.", "total_questions": 20}
        import httpx
        original = httpx.Client.post
        budgets = []
        def record(client, *args, **kwargs):
            if not isinstance(client, TestClient):
                budgets.append(client.timeout.read)
            return original(client, *args, **kwargs)
        with patch.object(httpx.Client, "post", record):
            reply = self.call("quiz", [self.target("exam"), self.target("429")], quiz)
            self.assertEqual(reply.status_code, 200)
            self.assertGreater(budgets[0], 100)
        limited = self.call("quiz", [self.target("429")], quiz)
        self.assertEqual(limited.status_code, 429)
        self.assertNotIn("private-upstream-detail", limited.text)

    def test_parallel_models_are_isolated(self):
        def run(model):
            return self.call("translate", [self.target(model)], {"message": "query"}).json()["translated_query"]
        with ThreadPoolExecutor(max_workers=3) as pool:
            self.assertEqual(list(pool.map(run, ["a", "b", "c"])), ["a answer", "b answer", "c answer"])
        for _, headers, body in self.stub.calls:
            self.assertEqual(headers["Authorization"], "Bearer sample-" + body["model"])

    def test_custom_request_and_response(self):
        target = {**self.target("team/alt"), "protocol": "custom-json",
                  "request": {"path": "/infer",
                              "headers": {"x-api-key": "{secret:alt}", "anthropic-version": "2023-06-01"},
                              "body": {"model": "{{model}}", "input": [{"query": "{{prompt}}"}], "limit": 17}},
                  "response": {"text": "$.items[*].value", "model": "meta.name",
                               "promptTokens": "meta.input", "completionTokens": "meta.output"}}
        message = 'hello "{context}"\n{{model}}'
        response = self.call("translate", [target], {"message": message, "custom_prompt": "saved {message}"})
        self.assertEqual(response.json()["translated_query"], "first second")
        self.assertEqual(response.json()["usage"]["total_tokens"], 11)
        path, headers, body = self.stub.calls[-1]
        self.assertEqual(path, "/v1/infer")
        self.assertEqual(headers["x-api-key"], "sample-team/alt")
        self.assertEqual(headers["anthropic-version"], "2023-06-01")
        self.assertEqual(body, {"model": "team/alt", "input": [{"query": "saved " + message}], "limit": 17})
        target["response"]["text"] = "wrong.path"
        self.assertFalse(self.call("test", [target]).json()["valid"])
        target["request"]["path"] = "/../private"
        self.assertEqual(self.call("test", [target]).status_code, 422)
        target["request"]["path"] = "/infer"
        target["request"]["headers"] = {"Host": "blocked"}
        self.assertEqual(self.call("test", [target]).status_code, 422)
        target["request"]["headers"] = {"Authorization": "Bearer {env:SECRET}"}
        self.assertEqual(self.call("test", [target]).status_code, 422)
        self.assertEqual(len(self.stub.calls), 2)

    def test_saved_prompts_are_used_verbatim(self):
        data = {"chat": {"message": "A", "context_documents": [
                    {"document_id": 1, "document_name": "ref", "summary_content": "facts"}]},
                "summary": {"text": "Text"}, "quiz": {"text": "An example for the quiz."},
                "translate": {"message": "B"},
                "moderation": {"document_id": 1, "title": "T", "subject_name": "name", "subject_code": "101"},
                "test": {}}
        for task, payload in data.items():
            response = self.call(task, [self.target("exam" if task == "quiz" else "moderator")],
                                 {**payload, "custom_prompt": "DB-" + task})
            self.assertEqual(response.status_code, 200, task)
            self.assertEqual(self.stub.calls[-1][2]["messages"][-1]["content"], "DB-" + task)
        self.assertEqual(self.call("test", [self.target("demo")], {"custom_prompt": ""}).status_code, 422)

    def test_unapproved_destinations_blocked(self):
        for address in ["http://127.0.0.1:8000", "https://127.0.0.1", "https://169.254.169.254"]:
            with self.assertRaises(InferenceError):
                _destination(Target(**{**self.target("blocked"), "baseURL": address}))
        with patch("socket.getaddrinfo", return_value=[(None, None, None, None, ("1.1.1.1", 443))]):
            base, headers, extensions = _destination(Target(**{**self.target("ok"), "baseURL": "https://gateway.example/v1"}))
            self.assertEqual(base, "https://1.1.1.1/v1")
            self.assertEqual(headers["Host"], extensions["sni_hostname"])
