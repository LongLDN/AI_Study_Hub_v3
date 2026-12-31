"""Small, non-executable mapping language for an individual model."""
import json
import re
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator


class InferenceError(Exception):
    def __init__(self, message, *, status_code=None):
        super().__init__(message)
        self.status_code = status_code


_BLOCKED_HEADERS = {
    "host", "content-length", "transfer-encoding", "connection", "keep-alive",
    "proxy-authenticate", "proxy-authorization", "te", "trailers", "upgrade",
    "cookie", "set-cookie", "content-encoding", "content-type", "trailer", "expect",
    "forwarded", "x-real-ip", "x-http-method-override", "x-original-url", "x-rewrite-url",
}
_SENSITIVE_HEADER = re.compile(r"api-?key|auth|token|secret|password|(?:^|-)key$")
_SECRET_PLACEHOLDER = re.compile(r"\{secret:([^{}]+)}")
_SECRET_NAME = re.compile(r"^[a-z][a-z0-9_-]{0,62}(?:/[a-z][a-z0-9_-]{0,62})?$")
_ENV_PLACEHOLDER = re.compile(r"\{env:[^{}]+}")
_VARIABLE = re.compile(r"\{\{([^{}]+)}}")
_PATH = re.compile(r"(?:\$\.)?[\w-]+(?:\.[\w-]+|\[(?:[0-9]{1,6}|\*)])*")


def _reject_body_secret(item):
    if isinstance(item, str):
        if _SECRET_PLACEHOLDER.search(item):
            raise ValueError("Secret placeholder is only allowed in request.headers")
    elif isinstance(item, list):
        for value in item:
            _reject_body_secret(value)
    elif isinstance(item, dict):
        for value in item.values():
            _reject_body_secret(value)


class RequestMapping(BaseModel):
    model_config = ConfigDict(extra="forbid")
    method: Literal["POST"] = "POST"
    path: str
    headers: dict[str, str] = Field(default_factory=dict)
    body: dict

    @model_validator(mode="after")
    def validate_mapping(self):
        path = self.path.replace("{{model}}", "model")
        if not re.fullmatch(r"/[A-Za-z0-9_./:~-]*", path) or any(x in path for x in ("//", "..", "/./")):
            raise ValueError("Invalid path")
        seen = set()
        secret_found = ""
        for key, value in self.headers.items():
            lower = key.lower().replace("_", "-")
            if (not re.fullmatch(r"[A-Za-z0-9._-]+", key) or lower in seen
                    or lower in _BLOCKED_HEADERS or lower.startswith(("proxy-", "x-forwarded-"))):
                raise ValueError("Invalid or blocked header")
            seen.add(lower)
            if not re.fullmatch(r"[!-~](?:[ -~]{0,510}[!-~])?", value) or _ENV_PLACEHOLDER.search(value):
                raise ValueError("Invalid header value")
            if "{secret:" in _SECRET_PLACEHOLDER.sub("", value):
                raise ValueError("Invalid secret placeholder")
            matches = _SECRET_PLACEHOLDER.findall(value)
            if matches:
                if len(matches) > 1 or secret_found or not _SECRET_NAME.fullmatch(matches[0]):
                    raise ValueError("Invalid secret placeholder")
                secret_found = matches[0]
            elif _SENSITIVE_HEADER.search(lower):
                raise ValueError("Authentication header must use {secret:<name>}")
        _reject_body_secret(self.body)
        return self

    def secret_name(self) -> str:
        for value in self.headers.values():
            match = _SECRET_PLACEHOLDER.search(value)
            if match:
                return match.group(1)
        return ""

    def render_headers(self, key: str) -> dict[str, str]:
        secret = self.secret_name()
        if secret:
            if not key or not re.fullmatch(r"[!-~]{1,4096}", key):
                raise InferenceError("Missing or invalid credential.")
            return {name: _SECRET_PLACEHOLDER.sub(lambda _: key, value)
                    for name, value in self.headers.items()}
        if key:
            raise InferenceError("Unexpected credential for headerless request.")
        return dict(self.headers)

    def render(self, model: str, prompt: str, system: str):
        variables = {"model": model, "prompt": prompt, "system": system}
        if "{{model}}" in self.path and not re.fullmatch(r"[a-zA-Z0-9][a-zA-Z0-9_.-]*", model):
            raise InferenceError("Invalid model in request path.")
        used = set()

        def replace(match):
            name = match[1]
            if name not in variables:
                raise InferenceError("Unknown request placeholder.")
            used.add(name)
            return variables[name]

        def expand(item):
            if isinstance(item, str):
                return _VARIABLE.sub(replace, item)
            if isinstance(item, list):
                return [expand(v) for v in item]
            if isinstance(item, dict):
                return {k: expand(v) for k, v in item.items()}
            return item

        body = expand(self.body)
        if "prompt" not in used:
            raise InferenceError("Missing {{prompt}} in request body.")
        return self.path.replace("{{model}}", model), body


def _values(data, path):
    if not path:
        return []
    nodes = [data]
    for field, index in re.findall(r"([\w-]+)|\[(\d+|\*)]", path):
        children = []
        for node in nodes:
            if field and isinstance(node, dict) and field in node:
                children.append(node[field])
            elif index and isinstance(node, list):
                if index == "*":
                    children.extend(item for item in node if not isinstance(item, dict) or not item.get("thought"))
                elif int(index) < len(node):
                    children.append(node[int(index)])
        nodes = children
    return nodes


class ResponseMapping(BaseModel):
    model_config = ConfigDict(extra="forbid")
    text: str
    model: str | None = None
    promptTokens: str | None = None
    completionTokens: str | None = None
    totalTokens: str | None = None

    @model_validator(mode="after")
    def validate_mapping(self):
        for path in self.model_dump(exclude_none=True).values():
            if len(path) > 300 or not _PATH.fullmatch(path):
                raise ValueError("Invalid response path")
        return self

    def extract(self, data):
        # Interactions may also contain inputs, tool results and thought steps.
        steps = data.get("steps") if isinstance(data, dict) else None
        if (isinstance(steps, list) and self.text == "steps[*].content[*].text"
                and (data.get("object") == "interaction" or any(
                    isinstance(step, dict) and step.get("type") == "model_output" for step in steps))):
            outputs = [step for step in steps if isinstance(step, dict) and step.get("type") == "model_output"]
            values = _values({"steps": outputs}, self.text)
        else:
            values = _values(data, self.text)
        text = "".join(v if isinstance(v, str) else json.dumps(v, ensure_ascii=False)
                       for v in values if isinstance(v, (str, dict, list))).strip()
        if not text:
            raise InferenceError("No usable content at response.text. Check the JSON path.")
        usage = {}
        for key, path in (("prompt_tokens", self.promptTokens), ("completion_tokens", self.completionTokens),
                          ("total_tokens", self.totalTokens)):
            value = next(iter(_values(data, path)), None)
            if type(value) is int and 0 <= value < 2**31:
                usage[key] = value
        if "total_tokens" not in usage and len(usage) == 2:
            usage["total_tokens"] = sum(usage.values())
        return text, next(iter(_values(data, self.model)), ""), usage
