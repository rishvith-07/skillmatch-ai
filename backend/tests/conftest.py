from pathlib import Path
from tempfile import TemporaryDirectory

import pytest
from app.core.config import ROOT, Settings
from app.main import create_app
from fastapi.testclient import TestClient

HEADERS = {"X-SkillMatch": "1"}
PERSON = {"name": "Maya Chen", "email": "maya@example.com", "password": "example-phrase-42"}


def pytest_configure(config):
    # Windows can deny access to a previous user's shared pytest temp directory.
    # Give each run its own disposable path and honor any explicit --basetemp.
    if config.option.basetemp is None:
        directory = ROOT / ".local"
        directory.mkdir(exist_ok=True)
        scratch = TemporaryDirectory(prefix="pytest-", dir=directory)
        config.add_cleanup(scratch.cleanup)
        config.option.basetemp = str(Path(scratch.name) / "work")


@pytest.fixture
def application(tmp_path):
    return create_app(
        Settings(
            environment="test",
            database_url=f"sqlite:///{(tmp_path / 'test.db').as_posix()}",
            app_origins="http://testserver",
            semantic_enabled=False,
        )
    )


@pytest.fixture
def client(application):
    with TestClient(application, headers=HEADERS) as client:
        yield client


@pytest.fixture
def signed(client):
    assert client.post("/api/auth/register", json=PERSON).status_code == 201
    return client
