from app.core.config import Settings
from app.main import create_app
from fastapi.testclient import TestClient


def test_health_and_request_boundary(tmp_path):
    config = Settings(
        environment="test",
        database_url="sqlite://",
        model_dir=tmp_path,
        app_origins="http://localhost:5173",
    )
    with TestClient(create_app(config)) as client:
        response = client.get("/api/health")
        assert response.json() == {"status": "ok", "semantic_files": False}
        assert response.headers["cache-control"] == "no-store"
        assert client.post("/api/parse").status_code == 403
        assert (
            client.post(
                "/api/parse", headers={"X-SkillMatch": "1", "Origin": "https://example.org"}
            ).status_code
            == 403
        )
        assert (
            client.post(
                "/api/parse", headers={"X-SkillMatch": "1", "Content-Length": "9000000"}
            ).status_code
            == 413
        )
        assert "/api/health" in client.get("/api/openapi.json").json()["paths"]
