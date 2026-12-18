# Running SkillMatch AI

The default stack uses one API worker, a local SQLite database and CPU inference. Run commands from the repository root. Local development binds to loopback. No third-party inference service or API key is required.

## Local development

Install **Python 3.12** with `venv` and pip, **Node.js 24** with npm, and Git. Use a 64-bit machine. The pinned quantized model targets x86-64 CPUs with AVX2. The first run needs network access for package registries and, unless disabled, Hugging Face.

### Windows PowerShell

```powershell
git clone https://github.com/rishvith-07/skillmatch-ai
Set-Location skillmatch-ai
.\scripts\start.ps1 -Check
.\scripts\start.ps1
```

If PowerShell blocks scripts, use `py -3.12 scripts/dev.py` or an existing `.\.venv\Scripts\python.exe scripts/dev.py`. No machine-wide policy change is necessary.

### Linux

```bash
git clone https://github.com/rishvith-07/skillmatch-ai
cd skillmatch-ai
python3.12 scripts/dev.py --check
python3.12 scripts/dev.py
```

[The launcher](../scripts/dev.py) installs wheels into `.venv`, runs `npm ci` in `frontend` and checks the model and tokenizer against [pinned SHA-256 digests](../scripts/fetch_model.py). Dependency fingerprints live in `.local`. It starts FastAPI and Vite, checks the homepage and calls the demo through the proxy. Stop both with **Ctrl+C**. Restart after Python changes. Vite reloads frontend edits.

| Option in PowerShell | Option in Python | Effect |
|---|---|---|
| `-Check` | `--check` | Use ports 8031 and 5191 with an in-memory database and exit after the smoke test. |
| `-Baseline` | `--baseline` | Skip the model download and disable embeddings. Existing packages are still needed. |
| `-Install` | `--install` | Repeat package installation even if dependency fingerprints match. |

Open [the application](http://127.0.0.1:5173), [development API docs](http://127.0.0.1:8000/api/docs) or [health](http://127.0.0.1:8000/api/health). Use one hostname consistently so the browser sends the expected session cookie. Vite forwards `/api/` to the API on port 8000.

## Docker Compose

Use Docker with a running Linux engine and a recent Compose plugin. The [Compose file](../docker-compose.yml) builds both images. It exposes **only** `127.0.0.1:8080`. The API runs as an unprivileged user on the internal network.

```sh
docker compose config --quiet
docker compose up --build -d --wait --wait-timeout 150
docker compose ps
```

Visit [the web app](http://127.0.0.1:8080), [health](http://127.0.0.1:8080/api/health) and [demo](http://127.0.0.1:8080/api/demo). `semantic_files` indicates file presence and configuration. Look for `all-MiniLM` in a demo result to confirm actual inference.

Use `docker compose down` to stop the stack. The named `accounts` volume retains the SQLite file under `/srv/skillmatch/storage`. Local Python uses `.local/skillmatch.db` instead. Avoid deleting the volume when rebuilding.

To build without downloading weights, set `INCLUDE_MODEL=false` and `SEMANTIC_ENABLED=false` in the root `.env` and rebuild. Restore both to `true` and rebuild for semantic matching. An image containing the weights must retain the model’s [license and attribution](../data/README.md) if redistributed.

## Configuration

You can copy [`.env.example`](../.env.example) to `.env`. Real environment variables take precedence. Keep secrets and personal data out of version control. Restart the API after configuration changes.

| Variable | Meaning |
|---|---|
| `ENVIRONMENT` | `development` by default. `production` requires a strong key and explicit HTTPS origins, enables Secure cookies and disables interactive docs and the OpenAPI route. |
| `SECRET_KEY` | A blank development key is regenerated at startup, invalidating sessions. Provide a persistent random value in production. |
| `APP_ORIGINS` | Comma-separated browser origins with scheme and optional port. No paths or wildcards. Use the public HTTPS origin in production. |
| `DATABASE_URL` | Leave unset for SQLite. For PostgreSQL use `postgresql+psycopg://USER:PASSWORD@HOST:5432/DBNAME` from a secret store. In Docker the host must be reachable from the API container. |
| `SESSION_HOURS` | Session lifetime, 1–720 hours. Default 24. |
| `SEMANTIC_ENABLED` | Enable CPU inference when local files are available. Default `true`. |
| `MODEL_DIR` | Optional absolute local model directory for the Python runner. Container builds use their own baked-in cache. |
| `CPU_THREADS` | ONNX intra-op threads per worker, 1–16. Default 2. |
| `INCLUDE_MODEL` | Compose build option. Default `true`. |

## Before operating a public instance

1. Generate a fresh key with `python -c "import secrets; print(secrets.token_urlsafe(48))"` in a private terminal. Supply it through the deployment’s secret store. Reuse it across workers. Key rotation invalidates existing cookies.
2. Configure `ENVIRONMENT=production` and only the actual HTTPS site in `APP_ORIGINS`. Terminate TLS at a trusted reverse proxy in front of the loopback web port. Keep the API private. The included Nginx overwrites forwarded client IPs. An additional proxy can group users under one IP, so configure trusted addresses and rate limiting at that edge.
3. Use a dedicated database role, encrypted transport and protected backups. Table creation is automatic for a new database. Introduce reviewed migrations before changing a live schema. Test restoration and document retention, deletion and access policies. Saved excerpts and exported PDFs can contain personal data.
4. Set request and worker budgets, monitor latency, memory and failures, and test concurrency with representative documents. Keep request bodies, cookies, search queries and uploaded files out of logs. Guest demos use fixed fictional data.
5. Run [the quality checks](../.github/workflows/quality.yml), then verify registration, a report, deletion and logout with fictional data over HTTPS. Confirm the cookie is Secure and the API docs are disabled. Review dependencies, privacy and abuse controls before exposing registration. There is no email verification, password recovery or production monitoring service.

## Troubleshooting

| Symptom | First check |
|---|---|
| Missing Python, `venv` or Node | Check `python --version` and `node --version`. On Linux install the venv package for Python 3.12. On Windows reopen the terminal after installing prerequisites. |
| Locked files on Windows | Stop an existing Vite server before `-Install`. If sync software locks the dependency directories, use a local checkout outside the sync folder. |
| Port in use | Close the existing project server in its terminal. The check mode uses separate ports. |
| Docker daemon unavailable | Check `docker version` for a server and `docker desktop status` on Windows. A stopped Linux engine cannot build images. The Python launcher works independently of Docker and WSL. |
| Container fails to start | Inspect `docker compose ps -a` and `docker compose logs --tail 60 api web`. Check database connectivity, volume permissions and production origin/key requirements. |
| MiniLM unavailable | Use baseline mode immediately. When online run `python scripts/fetch_model.py --configured` in the activated environment, then restart. Never disable checksum checks. |
| HTTP 403 on a write | Match the browser origin to `APP_ORIGINS` and send `X-SkillMatch: 1`. Keep frontend and API behind the same host. |
| HTTP 401 after restarting | Sign in again. If development sessions need to survive restarts, configure a persistent key. |
| HTTP 413 or 422 | Use a readable PDF, DOCX or TXT up to 5 MiB. Maximums are 25 PDF pages, 40,000 resume characters and 16,000 characters per job. For scans, paste OCR text. |
| HTTP 429 | Observe `Retry-After`. Login limits use ten-minute windows per email and per client address. |
| Browser tests cannot start | Build the frontend first. Install Chromium with `npx playwright install chromium` from `frontend` or set `PLAYWRIGHT_CHANNEL=chrome` for an installed Chrome. Ports 4173 and 8010 must be free. |
