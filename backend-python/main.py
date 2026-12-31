from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from starlette.responses import JSONResponse

from src.api.semantic import router as semantic_router
from src.api.document_routes import router as document_router
from src.api.quiz_routes import router as quiz_router
from src.api.routes import router as chat_router
from src.api.routed_routes import router as routed_router
from src.core.config import get_settings

settings = get_settings()


def configured_cors_origins() -> list[str]:
    return [
        origin.strip()
        for origin in settings.cors_origins.split(",")
        if origin.strip()
    ]


app = FastAPI(
    title="AI Study Hub Inference API",
    description="AI generation API: receive study context from Spring Boot and answer with a configured LLM.",
    version="0.1.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=configured_cors_origins(),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def require_internal_api_key(request, call_next):
    internal_api_key = settings.internal_api_key.strip()
    if internal_api_key and request.url.path != "/health":
        provided_key = request.headers.get("x-internal-api-key", "")
        if provided_key != internal_api_key:
            return JSONResponse(
                status_code=401,
                content={"detail": "Invalid internal API key."},
            )
    return await call_next(request)


app.include_router(routed_router)
app.include_router(semantic_router)
app.include_router(chat_router, prefix="/api/chat", tags=["AI Chat Bot"])
app.include_router(document_router, prefix="/api/documents", tags=["Documents"])
app.include_router(quiz_router, prefix="/api/quiz", tags=["Quiz"])


@app.get("/health", tags=["Health"])
def health_check():
    return {"status": "ok", "llm_provider": "json-template", "llm_provider_order": []}
