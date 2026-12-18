"""Disposable loopback API for browser checks. Does not open the development database."""

import sys
from pathlib import Path
from tempfile import TemporaryDirectory

import uvicorn

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))

if __name__ == "__main__":
    from app.core.config import Settings
    from app.main import create_app

    with TemporaryDirectory(prefix="skillmatch-test-") as folder:
        config = Settings(
            _env_file=None,
            environment="test",
            app_origins="http://127.0.0.1:4173",
            database_url=f"sqlite:///{Path(folder).as_posix()}/browser.db",
        )
        uvicorn.run(
            create_app(config), host="127.0.0.1", port=8010, access_log=False, log_level="warning"
        )
