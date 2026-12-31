"""Request-local adapters for the JSON model catalog. Never forward provider error bodies."""
from dataclasses import dataclass
from ipaddress import ip_address, ip_network
import re
import socket
from time import monotonic, sleep
from typing import Literal
from urllib.parse import urlsplit

import httpx
from pydantic import BaseModel, ConfigDict, Field, SecretStr, model_validator

from src.core.config import get_settings
from src.llm.model_mapping import InferenceError, RequestMapping, ResponseMapping


class Target(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)
    provider: str = Field(pattern=r"^[a-z][a-z0-9_-]{0,62}$")
    protocol: Literal["custom-json"] = "custom-json"
    baseURL: str = Field(max_length=512)
    key: SecretStr = SecretStr("")
    modelID: str = Field(min_length=1, max_length=256)
    systemPrompt: str = ""
    request: RequestMapping
    response: ResponseMapping

    @model_validator(mode="after")
    def check_credentials(self):
        has_secret = bool(self.request.secret_name())
        has_key = bool(self.key.get_secret_value())
        if has_secret != has_key:
            raise ValueError("Invalid credential")
        return self


def _destination(target: Target):
    base = target.baseURL.rstrip("/")
    url = urlsplit(base)
    allowed = {s.strip().rstrip("/") for s in get_settings().ai_local_base_urls.split(",") if s.strip()}
    if (not url.hostname or url.username is not None or url.password is not None or url.query or url.fragment
            or url.scheme not in ("http", "https") or ".." in url.path or "//" in url.path
            or not re.fullmatch(r"[A-Za-z0-9_./~-]*", url.path)):
        raise InferenceError("Invalid provider URL.")
    if base in allowed:
        # Local exceptions are controlled by deployment, never by admin JSON.
        addr = ip_address(url.hostname)
        if not (addr.is_loopback or addr.is_private) or addr.is_link_local or addr.is_unspecified or addr.is_multicast:
            raise InferenceError("Invalid local endpoint.")
        return base, {}, {}
    if url.scheme != "https" or not target.request.secret_name():
        raise InferenceError("Use HTTPS with credentials or allow the exact local URL in AI_LOCAL_BASE_URLS.")
    addresses = [ip_address(info[4][0]) for info in socket.getaddrinfo(
        url.hostname, url.port or 443, type=socket.SOCK_STREAM)]
    for address in addresses:
        if (not address.is_global or address.is_multicast or address.is_reserved
                or address in ip_network("64:ff9b::/96")
                or (address.version == 6 and (address.ipv4_mapped or address.sixtofour or address.teredo))):
            raise InferenceError("Address blocked by the provider network policy.")
    if not addresses:
        raise InferenceError("Could not resolve the provider.")
    # Connect to the checked IP without a second DNS lookup. Keep TLS validation on the original host.
    addr = min(addresses, key=lambda ip: ip.version)
    pinned = httpx.URL(base).copy_with(host=str(addr))
    return str(pinned).rstrip("/"), {"Host": url.netloc}, {"sni_hostname": url.hostname}


def _request(target: Target, prompt: str):
    base, headers, extensions = _destination(target)
    headers.update(target.request.render_headers(target.key.get_secret_value()))
    path, body = target.request.render(target.modelID, prompt, target.systemPrompt)
    endpoint = base + path
    return endpoint, {"headers": headers, "extensions": extensions, "json": body}


@dataclass(frozen=True)
class InferenceResult:
    text: str
    usage: dict


class RoutedClient:
    def __init__(self, targets: list[Target], *, quiz=False):
        self.quiz = quiz
        self.targets = targets
        self.usage = {}
        self.reported = ""

    @staticmethod
    def estimate_usage(provider: str, model_name: str, prompt: str, answer: str) -> dict:
        inputs = max(1, round(len(prompt) / 4))
        outputs = max(1, round(len(answer) / 4))
        return {"provider": provider, "model_name": model_name, "prompt_tokens": inputs,
                "completion_tokens": outputs, "total_tokens": inputs + outputs, "estimated": True}

    def generate(self, prompt: str, *, connection_test: bool = False) -> InferenceResult:
        # Leave headroom for the Java and UI deadlines on slower Interactions responses.
        test_budget = 45 if connection_test and self.targets[0].request.path.endswith("/interactions") else 15
        # Long quizzes include explanations for every option. Reserve time for fallback
        # without halving the primary model budget when a backup is configured.
        deadline = monotonic() + (test_budget if connection_test else (180 if self.quiz else 50))
        failure = "Provider timeout."
        failure_status = None
        for index, target in enumerate(self.targets):
            try:
                failure_status = None
                endpoint, kwargs = _request(target, prompt)
                remaining = deadline - monotonic()
                count = len(self.targets) - index
                budget = remaining / count
                if self.quiz and not connection_test and index == 0 and count > 1:
                    budget = remaining * 2 / 3
                if budget <= 0:
                    break
                timeout = httpx.Timeout(budget, connect=min(5, budget)) if connection_test else budget
                with httpx.Client(timeout=timeout, trust_env=False, follow_redirects=False) as client:
                    response = client.post(endpoint, **kwargs)
                    retried = False
                    if (connection_test and response.status_code == 503
                            and urlsplit(target.baseURL).hostname == "generativelanguage.googleapis.com"):
                        delay = response.headers.get("Retry-After", "1").strip()
                        if delay.isdigit() and len(delay) <= 2 and deadline - monotonic() > int(delay) + 2:
                            sleep(int(delay))
                            remaining = deadline - monotonic()
                            if remaining > 1:
                                retried = True
                                response = client.post(endpoint, timeout=httpx.Timeout(
                                    remaining, connect=min(5, remaining)), **kwargs)
                status = response.status_code
                if connection_test and status == 503:
                    suffix = " after one retry" if retried else ""
                    raise InferenceError(f"Provider HTTP 503: service temporarily unavailable{suffix}. Try again later.")
                if status == 429 or status >= 500:
                    failure_status = status
                    failure = f"Provider HTTP {status}."
                    continue
                if not response.is_success:
                    raise InferenceError(f"Provider HTTP {status}. Check model, endpoint and credentials.",
                                         status_code=status)
                data = response.json()
                text, reported, metrics = target.response.extract(data)
                usage = ({**metrics, "estimated": False} if metrics else
                         self.estimate_usage(target.provider, target.modelID, prompt, text))
                self.reported = reported if isinstance(reported, str) and re.fullmatch(r"[\w.:/@-]{1,256}", reported) else ""
                self.usage = {**usage, "provider": target.provider, "model_name": self.reported or target.modelID}
                return InferenceResult(text=text, usage=self.usage)
            except socket.gaierror:
                failure = "Could not resolve the provider hostname."
            except httpx.ConnectTimeout:
                failure = "Timed out connecting to the provider."
            except httpx.ReadTimeout:
                failure = "Connected, but timed out waiting for the provider response."
            except httpx.TimeoutException:
                failure = "Provider request timed out."
            except httpx.NetworkError:
                failure = "Network connection to the provider failed."
            except InferenceError:
                raise
            except Exception:
                raise InferenceError("Invalid endpoint or model response.") from None
        raise InferenceError(failure, status_code=failure_status)
