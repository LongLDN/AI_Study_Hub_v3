"""Local-only multilingual retrieval. Never route candidates through an external model."""
import json
import logging
from collections import OrderedDict
from functools import lru_cache
from hashlib import sha256
from threading import Lock
from typing import Annotated
from unicodedata import normalize

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field, StringConstraints

from src.core.config import PROJECT_ROOT, get_settings

router = APIRouter()
MODEL = PROJECT_ROOT / "models" / "node_modules" / "researchbook-e5-multi"
lock = Lock()


class SearchBatch(BaseModel):
    query: str = Field(min_length=1, max_length=4000)
    texts: list[Annotated[str, StringConstraints(max_length=4000)]] = Field(min_length=1, max_length=32)


class Question(BaseModel):
    query: str = Field(min_length=1, max_length=4000)


@lru_cache(maxsize=1)
def language_detector():
    from langdetect import DetectorFactory, PROFILES_DIRECTORY

    factory = DetectorFactory()
    factory.load_profile(PROFILES_DIRECTORY)
    factory.set_seed(0)
    return factory


def language(text):
    from langdetect.lang_detect_exception import LangDetectException

    detector = language_detector().create()
    detector.append(text)
    try:
        predictions = detector.get_probabilities()
        if predictions and predictions[0].prob >= 0.75:
            return predictions[0].lang
    except LangDetectException:
        pass
    return "und"


@lru_cache(maxsize=1)
def intent_vectors():
    # Encode examples as questions, not passages. Reuse them across requests.
    config = json.loads((PROJECT_ROOT / "src/core/chat_intents.json").read_text(encoding="utf-8"))
    labels, samples = zip(*((label, "query: " + sample)
                            for label, examples in config.items() for sample in examples))
    return labels, encoder().encode(list(samples))


def classify(text):
    labels, vectors = intent_vectors()
    query = encoder().encode(["query: " + normalize("NFC", text)])[0]
    best = {}
    for label, score in zip(labels, vectors @ query):
        best[label] = max(best.get(label, -1), float(score))
    first, second = sorted(best, key=best.get, reverse=True)[:2]
    if best[first] < 0.85 or best[first] - best[second] < 0.02:
        return "study"
    return first


@router.post("/internal/v2/chat-intent", include_in_schema=False)
def analyze(question: Question):
    if not get_settings().internal_api_key.strip():
        raise HTTPException(503, "Internal authentication required.")
    result = {"language": language(question.query), "intent": "study"}
    if lock.acquire(timeout=1):
        try:
            result["intent"] = classify(question.query)
        except Exception as exc:
            logging.getLogger(__name__).warning("Chat intent unavailable (%s)", type(exc).__name__)
        finally:
            lock.release()
    return result


class Encoder:
    def __init__(self):
        import onnxruntime as ort
        from tokenizers import Tokenizer

        self.tokenizer = Tokenizer.from_file(str(MODEL / "tokenizer.json"))
        self.tokenizer.enable_truncation(max_length=512)
        self.tokenizer.enable_padding(pad_id=self.tokenizer.token_to_id("<pad>"), pad_token="<pad>")
        options = ort.SessionOptions()
        options.intra_op_num_threads = 4
        self.session = ort.InferenceSession(str(MODEL / "model_quantized.onnx"), options,
                                            providers=["CPUExecutionProvider"])
        self.cache = OrderedDict()

    def encode(self, values):
        import numpy as np

        tokens = self.tokenizer.encode_batch(values)
        ids = np.array([t.ids for t in tokens], dtype=np.int64)
        mask = np.array([t.attention_mask for t in tokens], dtype=np.int64)
        inputs = {"input_ids": ids, "attention_mask": mask, "token_type_ids": np.zeros_like(ids)}
        hidden = self.session.run(None, {i.name: inputs[i.name] for i in self.session.get_inputs()})[0]
        pooled = (hidden * mask.astype(np.float32)[:, :, None]).sum(axis=1)
        return pooled / np.maximum(np.linalg.norm(pooled, axis=1, keepdims=True), 1e-9)

    def score(self, query, texts):
        import numpy as np

        # Keep only content digests and vectors across calls. A document edit invalidates its vector.
        keys, missing = [], {}
        for text in texts:
            text = normalize("NFC", " ".join(text.split()))
            key = sha256(text.encode()).digest()
            keys.append(key)
            if key in self.cache:
                self.cache.move_to_end(key)
            else:
                missing[key] = "passage: " + text
        ids = sorted(missing, key=lambda k: len(missing[k]))
        for start in range(0, len(ids), 4):
            batch = ids[start:start + 4]
            for key, vector in zip(batch, self.encode([missing[k] for k in batch])):
                self.cache[key] = vector.copy()
            while len(self.cache) > 4096:
                self.cache.popitem(last=False)
        q = self.encode(["query: " + normalize("NFC", query)])[0]
        return (np.stack([self.cache[key] for key in keys]) @ q).tolist()


@lru_cache(maxsize=1)
def encoder():
    return Encoder()


@router.post("/internal/v2/semantic", include_in_schema=False)
def rank(batch: SearchBatch) -> list[float]:
    if not get_settings().internal_api_key.strip():
        raise HTTPException(503, "Internal authentication required.")
    if not lock.acquire(timeout=2):
        raise HTTPException(503, "Local encoder busy.")
    try:
        return encoder().score(batch.query, batch.texts)
    except Exception:
        raise HTTPException(503, "Local encoder unavailable.") from None
    finally:
        lock.release()
