"""Disposable Chrome fixture. The real verifier reads a test public key from the parent."""

import json
import os
import secrets
import socket
import sys
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Thread
from types import SimpleNamespace

import uvicorn
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

ROOT = Path(__file__).resolve().parents[1]
WEB = ROOT / "frontend" / "dist"
sys.path.insert(0, str(ROOT / "backend"))


def run():
    from app.api import google
    from app.core.config import Settings
    from app.main import create_app

    key = os.environ["SKILLMATCH_TEST_PUBLIC_KEY"]

    def certificates(url, method):
        assert url.startswith("https://www.googleapis.com/") and method == "GET"
        return SimpleNamespace(status=200, data=json.dumps({"test": key}).encode())

    # Only Google's network response is replaced. No sign-in or signing shortcut is exposed.
    google.certificates = certificates
    with TemporaryDirectory(prefix="skillmatch-gis-") as folder, socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        origin = f"http://127.0.0.1:{sock.getsockname()[1]}"
        settings = Settings(
            _env_file=None,
            environment="test",
            secret_key=secrets.token_urlsafe(48),
            google_auth_enabled=True,
            google_client_id="1000000-testonly.apps.googleusercontent.com",
            app_origins=origin,
            database_url=f"sqlite:///{Path(folder).as_posix()}/auth.db",
        )
        app = create_app(settings)
        app.mount("/assets", StaticFiles(directory=WEB / "assets"))

        @app.get("/{path:path}", include_in_schema=False)
        def frontend(path: str):
            return FileResponse(WEB / (path if path in {"mark.svg", "theme.js"} else "index.html"))

        server = uvicorn.Server(uvicorn.Config(app, access_log=False, log_level="error"))

        def parent():
            # Worker termination closes the input pipe even on Windows.
            sys.stdin.buffer.read()
            server.should_exit = True

        Thread(target=parent, daemon=True).start()
        print(origin, flush=True)
        server.run(sockets=[sock])


if __name__ == "__main__":
    run()
