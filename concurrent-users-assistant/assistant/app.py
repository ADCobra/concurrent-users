"""The HTTP side: who may call, limits, errors and metrics."""

import logging
import os
import secrets
import time
from contextlib import asynccontextmanager

import httpx
from dotenv import load_dotenv
from fastapi import Depends, FastAPI, HTTPException, Response
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from langchain_core.language_models import BaseChatModel
from prometheus_client import CONTENT_TYPE_LATEST, CollectorRegistry, Counter, Histogram, generate_latest

from .graph import Kind, ModelFailed, build_graph
from .guardrails import find_messages_to_ai
from .models import describe_model, load_model
from .schemas import Answer, Interview, Questions
from .tools import create_tools

log = logging.getLogger("uvicorn.error")
bearer = HTTPBearer(auto_error=False)


def _error_code(error: Exception) -> tuple[int, str]:
    """Each provider has its own errors, but all of them carry the HTTP status."""
    status = getattr(error, "status_code", None) or getattr(error, "code", None)
    if status in (401, 403):
        return 502, "assistant-key"
    if status in (429, 503, 529):
        return 503, "assistant-busy"
    return 502, "assistant-failed"


def create_app(
    *,
    model_name: str,
    token: str,
    backend_url: str = "",
    model: BaseChatModel | None = None,
    transport: httpx.AsyncBaseTransport | None = None,
) -> FastAPI:
    if len(token) < 16:
        raise SystemExit("Set ASSISTANT_TOKEN to a random text of at least 16 characters.")
    model = model or load_model(model_name)
    name = describe_model(model_name)
    backend = (
        httpx.AsyncClient(
            base_url=backend_url,
            headers={"Authorization": f"Bearer {token}"},
            timeout=60,
            transport=transport,
        )
        if backend_url
        else None
    )

    registry = CollectorRegistry()
    answers = Counter("assistant_answers", "Answers by kind and outcome", ["kind", "outcome"], registry=registry)
    seconds = Histogram(
        "assistant_answer_seconds",
        "Time to answer",
        ["kind"],
        registry=registry,
        buckets=[1, 2, 5, 10, 20, 40, 80, 160],
    )
    tokens = Counter(
        "assistant_tokens",
        "Tokens used, which is what providers charge for",
        ["direction"],
        registry=registry,
    )
    faults = Counter(
        "assistant_faulty_drafts", "Drafts that a check sent back or cut down", ["kind"], registry=registry
    )

    @asynccontextmanager
    async def lifespan(_: FastAPI):
        yield
        if backend:
            await backend.aclose()

    def check_token(sent: HTTPAuthorizationCredentials | None = Depends(bearer)) -> None:
        if not sent or not secrets.compare_digest(sent.credentials.encode(), token.encode()):
            raise HTTPException(401, "wrong-token")

    app = FastAPI(title="ConcUsers assistant", version="1.0.0", lifespan=lifespan)

    @app.get("/health")
    async def health() -> dict[str, str]:
        """Says that the service is up, and which model it uses."""
        return {"status": "ok", "model": name}

    @app.get("/metrics", dependencies=[Depends(check_token)], include_in_schema=False)
    async def metrics() -> Response:
        return Response(generate_latest(registry), media_type=CONTENT_TYPE_LATEST)

    @app.post("/answers/{kind}", dependencies=[Depends(check_token)])
    async def answer(kind: Kind, interview: Interview) -> Answer:
        """Suggests follow-up questions, or drafts a scorecard."""
        if not interview.code.strip():
            raise HTTPException(422, "no-code")
        graph = build_graph(model, kind, interview, create_tools(interview, backend))
        started = time.monotonic()
        try:
            state = await graph.ainvoke({})
        except Exception as e:
            answers.labels(kind, "failed").inc()
            # Not the message, which can have the interview in it.
            log.error("Could not answer: %s", str(e) if isinstance(e, ModelFailed) else type(e).__name__)
            status, code = _error_code(e)
            raise HTTPException(status, code) from None
        finally:
            seconds.labels(kind).observe(time.monotonic() - started)
        answers.labels(kind, "ok").inc()
        tokens.labels("input").inc(state["input_tokens"])
        tokens.labels("output").inc(state["output_tokens"])
        if state["drafts"] > 1:
            faults.labels(kind).inc()
        draft = state["draft"]
        content = {"questions": draft.questions} if isinstance(draft, Questions) else {"scores": draft.scores}
        return Answer(model=name, warnings=find_messages_to_ai(interview.code), **content)

    return app


def create_app_from_env() -> FastAPI:
    load_dotenv()
    return create_app(
        model_name=os.environ.get("MODEL") or "demo",
        token=os.environ.get("ASSISTANT_TOKEN", ""),
        backend_url=os.environ.get("BACKEND_URL", ""),
    )
