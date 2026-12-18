"""Run only against the temporary CI Compose stack. Uses an isolated fictional account."""

import json
import os
import secrets
from http.cookiejar import CookieJar
from urllib.request import HTTPCookieProcessor, Request, build_opener

ORIGIN = "http://127.0.0.1:8080"


def check():
    if os.environ.get("GITHUB_ACTIONS") != "true":
        raise SystemExit("For local verification use scripts/dev.py --check instead.")
    client = build_opener(HTTPCookieProcessor(CookieJar()))

    def call(path, method="GET", body=None):
        request = Request(
            ORIGIN + "/api/" + path,
            method=method,
            headers={"Content-Type": "application/json", "X-SkillMatch": "1", "Origin": ORIGIN},
            data=json.dumps(body).encode() if body is not None else None,
        )
        with client.open(request, timeout=30) as response:
            if response.status == 204:
                return None
            if response.headers.get_content_type() == "application/pdf":
                return response.read()
            return json.load(response)

    with client.open(ORIGIN + "/login", timeout=30) as page:
        assert page.headers["Cross-Origin-Opener-Policy"] == "same-origin-allow-popups"
        assert "https://accounts.google.com/gsi/client" in page.headers["Content-Security-Policy"]
    assert not call("auth/google/config")["enabled"]
    demo = call("demo")
    sample = {"resume": demo["resume"], "job": demo["examples"][0]["job"]}
    guest = call("guest/analyses", "POST", sample)
    assert call("guest/report", "POST", guest).startswith(b"%PDF-")
    assert call("auth/session") is None
    account = {
        "name": "Container Check",
        "email": f"ci-{secrets.token_hex(6)}@example.org",
        "password": secrets.token_urlsafe(20),
    }
    call("auth/register", "POST", account)
    assert call("dashboard")["total"] == 0
    result = call("analyses", "POST", sample)
    assert result["score"] == guest["analysis"]["score"]
    assert result["semantic_model"] and result["score"] > 0
    path = "analyses/" + result["id"]
    assert call(path + "/report").startswith(b"%PDF-")
    assert call(path + "/favorite", "PATCH", {"favorite": True})["favorite"]
    call(path + "/roadmap", "PATCH", {})
    assert call("roadmap")
    call(path, "DELETE")
    assert not call("roadmap")
    assert call("dashboard")["total"] == 0
    call("auth/logout", "POST", {})
    assert call("auth/session") is None
    print("Nginx, guest analysis, accounts, MiniLM, favorites, roadmap, PDF and deletion passed.")


if __name__ == "__main__":
    check()
