"""HTTP boundary. Matching and document processing live outside the web layer."""

import logging
from contextlib import asynccontextmanager
from threading import BoundedSemaphore
from typing import Literal

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel
from sqlalchemy.orm import sessionmaker
from starlette.exceptions import HTTPException

from app.api import accounts, analyses, documents, google, guest, workspace
from app.core.config import Settings
from app.core.database import build_engine
from app.core.migrations import upgrade


class Health(BaseModel):
    status: Literal["ok"] = "ok"
    semantic_files: bool


def error(status: int, message: str, headers: dict | None = None):
    return JSONResponse({"detail": message}, status_code=status, headers=headers)


def create_app(config: Settings | None = None) -> FastAPI:
    settings = config or Settings()

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        engine = build_engine(settings.database_url)
        try:
            upgrade(engine)
            app.state.sessions = sessionmaker(engine, expire_on_commit=False)
            yield
        finally:
            engine.dispose()

    app = FastAPI(
        lifespan=lifespan,
        title="SkillMatch AI",
        version="2.0.0",
        docs_url=None if settings.production else "/api/docs",
        redoc_url=None,
        openapi_url=None if settings.production else "/api/openapi.json",
    )
    app.state.settings = settings
    app.include_router(accounts.router)
    app.include_router(google.router)
    app.include_router(documents.router)
    app.include_router(guest.router)
    app.include_router(workspace.router)
    app.include_router(analyses.router)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.origins,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PATCH", "DELETE"],
        allow_headers=["Content-Type", "X-SkillMatch"],
    )

    guest_slots = BoundedSemaphore(3)

    @app.middleware("http")
    async def boundary(request: Request, call_next):
        if request.method not in {"GET", "HEAD", "OPTIONS"}:
            # Cross-site forms cannot set this header. Only exact trusted origins pass preflight.
            origin = request.headers.get("origin")
            if request.headers.get("x-skillmatch") != "1" or (
                origin and origin not in settings.origins
            ):
                return error(403, "Request origin or client header rejected.")
            size = request.headers.get("content-length")
            limit = (
                5 * 1024 * 1024 + 16384
                if request.url.path in {"/api/parse", "/api/guest/parse"}
                else 1024 * 1024
            )
            if request.method in {"POST", "PATCH"} and (not size or not size.isdecimal()):
                return error(411, "A content length is required.")
            if size and (len(size) > 10 or not size.isdecimal() or int(size) > limit):
                return error(413, "The request exceeds the size limit.")
        guest_work = request.url.path.startswith("/api/guest/")
        if guest_work and not guest_slots.acquire(blocking=False):
            return error(
                429, "Guest analysis is busy. Please try again shortly.", {"Retry-After": "5"}
            )
        try:
            response = await call_next(request)
        except Exception as exc:
            # Parser and database exceptions may include fragments of a submitted document.
            logging.getLogger(__name__).error("Request failed (%s)", type(exc).__name__)
            response = error(500, "The server could not complete this request. Please try again.")
        finally:
            if guest_work:
                guest_slots.release()
        response.headers.update(
            {
                "Cache-Control": "no-store",
                "X-Content-Type-Options": "nosniff",
                "Referrer-Policy": "no-referrer",
                "X-Frame-Options": "DENY",
            }
        )
        return response

    @app.exception_handler(RequestValidationError)
    async def validation_error(request, exc):
        # Pydantic errors can include the original password or entire resume.
        first = exc.errors()[0]
        field = str(first["loc"][-1]).replace("_", " ").capitalize()
        message = first["msg"].removeprefix("Value error, ")
        return error(422, f"{field} — {message}")

    @app.exception_handler(HTTPException)
    async def http_error(request, exc):
        return error(exc.status_code, str(exc.detail), exc.headers)

    @app.get("/api/health", tags=["System"])
    def health() -> Health:
        files = all(
            (settings.model_dir / name).is_file() for name in ("model.onnx", "tokenizer.json")
        )
        return Health(semantic_files=settings.semantic_enabled and files)

    return app


app = create_app()
