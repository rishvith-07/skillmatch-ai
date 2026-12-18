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

    account = {
        "name": "Container Check",
        "email": f"ci-{secrets.token_hex(6)}@example.org",
        "password": secrets.token_urlsafe(20),
    }
    call("auth/register", "POST", account)
    demo = call("demo")
    result = call("analyses", "POST", {"resume": demo["resume"], "job": demo["examples"][0]["job"]})
    assert result["semantic_model"] and result["score"] > 0
    path = "analyses/" + result["id"]
    assert call(path + "/report").startswith(b"%PDF-")
    call(path, "DELETE")
    assert call("dashboard")["total"] == 0
    call("auth/logout", "POST", {})
    assert call("auth/session") is None
    print("Nginx, authentication, MiniLM, storage, export and deletion passed.")


if __name__ == "__main__":
    check()
