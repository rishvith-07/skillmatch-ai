"""One-command Windows/Linux development runner. Only project-local environments are modified."""

import argparse
import hashlib
import json
import os
import shutil
import signal
import socket
import subprocess
import sys
import time
from pathlib import Path
from urllib.error import URLError
from urllib.request import urlopen

ROOT = Path(__file__).resolve().parents[1]
WEB = ROOT / "frontend"
LOCAL = ROOT / ".local"
PYTHON = ROOT / ".venv" / ("Scripts/python.exe" if os.name == "nt" else "bin/python")
VITE = WEB / "node_modules" / "vite" / "bin" / "vite.js"


def run(*args, cwd=ROOT):
    subprocess.run(args, cwd=cwd, check=True)


def sync(name, files, missing, install, force):
    fingerprint = hashlib.sha256(b"".join(p.read_bytes() for p in files)).hexdigest()
    state = LOCAL / (name + ".stamp")
    if force or missing or not state.exists() or state.read_text() != fingerprint:
        print(f"Preparing {name}...", flush=True)
        install()
        state.write_text(fingerprint)


def prepare(args):
    if sys.version_info[:2] != (3, 12):
        raise SystemExit("Run with Python 3.12 for the locked dependencies.")
    node = shutil.which("node")
    npm = shutil.which("npm.cmd" if os.name == "nt" else "npm")
    if not node or not npm:
        raise SystemExit("Install Node.js 24 with npm.")
    version = subprocess.check_output([node, "--version"], text=True).strip()
    if tuple(map(int, version.lstrip("v").split(".")[:2])) < (22, 13):
        raise SystemExit("Use Node.js 22.13 or later. Node.js 24 is recommended.")
    LOCAL.mkdir(exist_ok=True)
    if not PYTHON.exists():
        run(sys.executable, "-m", "venv", ROOT / ".venv")
    backend = ROOT / "backend"
    requirements = [
        backend / p for p in ("requirements.txt", "requirements-dev.txt", "constraints.txt")
    ]

    def install_backend():
        run(
            PYTHON,
            "-m",
            "pip",
            "install",
            "--disable-pip-version-check",
            "--only-binary=:all:",
            "-r",
            requirements[1],
            "-c",
            requirements[2],
        )
        run(PYTHON, "-m", "pip", "check")

    ruff = PYTHON.parent / ("ruff.exe" if os.name == "nt" else "ruff")
    sync("python", requirements, not ruff.exists(), install_backend, args.install)
    sync(
        "frontend",
        [WEB / "package.json", WEB / "package-lock.json"],
        not VITE.exists(),
        lambda: run(npm, "ci", "--no-audit", "--no-fund", cwd=WEB),
        args.install,
    )
    if not args.baseline:
        try:
            run(PYTHON, ROOT / "scripts" / "fetch_model.py", "--configured")
        except subprocess.CalledProcessError:
            print(
                "MiniLM could not be verified. Using baseline signals for this run.",
                file=sys.stderr,
            )
            args.baseline = True
    return node


def available(port):
    with socket.socket() as probe:
        try:
            probe.bind(("127.0.0.1", port))
        except OSError as exc:
            raise SystemExit(
                f"Port {port} is already in use. Stop the other local server first."
            ) from exc


def wait_for(url, children):
    deadline = time.monotonic() + 90
    while time.monotonic() < deadline:
        if any(child.poll() is not None for child in children):
            raise RuntimeError("A development server exited during startup.")
        try:
            with urlopen(url, timeout=3) as response:
                return response.read()
        except (OSError, URLError):
            time.sleep(0.4)
    raise RuntimeError(f"Timed out waiting for {url}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--install", action="store_true", help="Refresh both local dependency environments"
    )
    parser.add_argument(
        "--baseline",
        action="store_true",
        help="Skip model download and use keyword and TF-IDF signals",
    )
    parser.add_argument(
        "--check",
        action="store_true",
        help="Smoke-test on separate ports with an in-memory database and exit",
    )
    args = parser.parse_args()
    api_port, web_port = (8031, 5191) if args.check else (8000, 5173)
    available(api_port)
    available(web_port)
    node = prepare(args)
    api_url = f"http://127.0.0.1:{api_port}"
    web_url = f"http://127.0.0.1:{web_port}"
    env = {**os.environ, "API_TARGET": api_url}
    if args.baseline:
        env["SEMANTIC_ENABLED"] = "false"
    if args.check:
        env.update(DATABASE_URL="sqlite://", ENVIRONMENT="test", APP_ORIGINS=web_url)
    children = []

    def stop(*_):
        raise KeyboardInterrupt

    signal.signal(signal.SIGTERM, stop)
    try:
        children.append(
            subprocess.Popen(
                [
                    PYTHON,
                    "-m",
                    "uvicorn",
                    "app.main:app",
                    "--app-dir",
                    "backend",
                    "--host",
                    "127.0.0.1",
                    "--port",
                    str(api_port),
                    "--no-access-log",
                ],
                cwd=ROOT,
                env=env,
            )
        )
        wait_for(api_url + "/api/health", children)
        children.append(
            subprocess.Popen(
                [node, VITE, "--host", "127.0.0.1", "--port", str(web_port), "--strictPort"],
                cwd=WEB,
                env=env,
            )
        )
        if b'id="root"' not in wait_for(web_url, children):
            raise RuntimeError("Unexpected frontend response.")
        demo = json.loads(wait_for(web_url + "/api/demo", children))
        if len(demo["examples"]) != 3:
            raise RuntimeError("The demo response is incomplete.")
        mode = (demo["examples"][0]["result"]["semantic_model"] or "baseline mode").replace(
            " · ", " / "
        )
        # Keep the displayed hostname consistent with Google's localhost origin.
        address = web_url if args.check else f"http://localhost:{web_port}"
        print(f"SkillMatch AI ready at {address} ({mode})", flush=True)
        if args.check:
            return
        print("Press Ctrl+C to stop both servers.", flush=True)
        while all(child.poll() is None for child in children):
            time.sleep(0.5)
        if any(child.returncode not in (None, 0) for child in children):
            raise RuntimeError("A development server stopped unexpectedly.")
    except KeyboardInterrupt:
        print("Stopping SkillMatch AI.")
    finally:
        for child in reversed(children):
            if child.poll() is None:
                child.terminate()
                try:
                    child.wait(timeout=10)
                except subprocess.TimeoutExpired:
                    child.kill()
                    child.wait()


if __name__ == "__main__":
    main()
