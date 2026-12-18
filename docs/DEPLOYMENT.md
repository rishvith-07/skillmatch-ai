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

Open [the application](http://localhost:5173), [development API docs](http://127.0.0.1:8000/api/docs) or [health](http://127.0.0.1:8000/api/health). Use one hostname consistently so the browser sends the expected session cookie. Vite forwards `/api/` to the API on port 8000.

For **Continue with Google**, follow the [Google setup guide](GOOGLE_AUTH_SETUP.md). The JavaScript origin is the web page you open, including its port. Keep the API behind the same-origin proxy. Google authentication is optional and the other sign-in and guest flows remain available when it is disabled.

## Docker Compose

Use Docker with a running Linux engine and a recent Compose plugin. The [Compose file](../docker-compose.yml) builds both images. It exposes **only** `127.0.0.1:8080`. The API runs as an unprivileged user on the internal network.

```sh
docker compose config --quiet
docker compose up --build -d --wait --wait-timeout 150
docker compose ps
```

Visit [the web app](http://localhost:8080), [health](http://localhost:8080/api/health) and [demo](http://localhost:8080/api/demo). `semantic_files` indicates file presence and configuration. Look for `all-MiniLM` in a demo result to confirm actual inference.

Use `docker compose down` to stop the stack. The named `accounts` volume retains the SQLite file under `/srv/skillmatch/storage`. Local Python uses `.local/skillmatch.db` instead. Avoid deleting the volume when rebuilding.

To build without downloading weights, set `INCLUDE_MODEL=false` and `SEMANTIC_ENABLED=false` in the root `.env` and rebuild. Restore both to `true` and rebuild for semantic matching. An image containing the weights must retain the model’s [license and attribution](../data/README.md) if redistributed.

## Configuration

You can copy [`.env.example`](../.env.example) to `.env`. Real environment variables take precedence. Keep secrets and personal data out of version control. Restart the API after configuration changes.

| Variable | Meaning |
|---|---|
| `ENVIRONMENT` | `development` by default. `production` requires a strong key and explicit HTTPS origins, enables Secure cookies and disables interactive docs and the OpenAPI route. |
| `SECRET_KEY` | A blank development key is regenerated at startup, invalidating sessions. Provide a persistent random value in production. |
| `GOOGLE_AUTH_ENABLED` | Set `true` to offer the official Google button. Default `false`. |
| `GOOGLE_CLIENT_ID` | OAuth Web client ID. The API exposes only this public ID and its availability. Never supply a client secret. |
| `APP_ORIGINS` | Comma-separated browser origins with scheme and optional port. No paths or wildcards. Use the public HTTPS origin in production. |
| `DATABASE_URL` | Leave unset for SQLite. For PostgreSQL use `postgresql+psycopg://USER:PASSWORD@HOST:5432/DBNAME` from a secret store. In Docker the host must be reachable from the API container. |
| `SESSION_HOURS` | Session lifetime, 1–720 hours. Default 24. |
| `SEMANTIC_ENABLED` | Enable CPU inference when local files are available. Default `true`. |
| `MODEL_DIR` | Optional absolute local model directory for the Python runner. Container builds use their own baked-in cache. |
| `CPU_THREADS` | ONNX intra-op threads per worker, 1–16. Default 2. |
| `INCLUDE_MODEL` | Compose build option. Default `true`. |

## Upgrading V1 data

1. Back up the database with SQLite's online backup facility or PostgreSQL's `pg_dump`. Check that the backup can be restored. Keep the same `DATABASE_URL` and persistent `SECRET_KEY`.
2. Restart the API on the new version. The [startup migration](../backend/app/core/migrations.py) uses a write lock in SQLite or an advisory transaction lock in PostgreSQL. It creates missing tables for provider identities, expiring sign-in challenges, preferences, favorites and roadmap steps. Existing users, password hashes, sessions and saved report JSON stay intact. Starting again is safe.
3. Sign in with an existing password account and open a previous report. Verify the dashboard and a fresh report on a test account. A switch between the local Python database and the separate Compose volume will show different accounts.

## Privacy and load limits

Guest files use the account parser and its 5 MiB upload limit. A temporary file may be spooled during multipart parsing. The server closes the upload after extraction. A guest comparison accepts up to three jobs and an account comparison accepts up to ten. The guest UI keeps drafts and signed reports in tab memory for at most one hour. PDF export and explicit save require the original browser binding, a valid report signature and an age under one hour. Clearing the tab removes the report even if the short-lived cookie has time remaining. A confirmed save persists the selected derived report using the destination account’s evidence preference.

Each API process allows three simultaneous guest requests. Matching and document parsing have separate worker limits. Guest processing uses fixed ten-minute budgets per client address for 20 uploads, 120 skill previews, 20 matching requests and 20 PDF exports. The server stores keyed counters without raw addresses and clears expired buckets on subsequent rate-limited requests. Google challenges are single-use and expire after ten minutes. The next challenge request clears expired rows. Return `Retry-After` headers intact through the proxy.

## Before operating a public instance

1. Generate a fresh key with `python -c "import secrets; print(secrets.token_urlsafe(48))"` in a private terminal. Supply it through the deployment’s secret store. Reuse it across workers. Key rotation invalidates existing cookies.
2. Configure `ENVIRONMENT=production` and only the actual HTTPS site in `APP_ORIGINS`. Terminate TLS at a trusted reverse proxy in front of the loopback web port. Keep the API private. The included Nginx overwrites forwarded client IPs. An additional proxy can group users under one IP, so configure trusted addresses and rate limiting at that edge.
3. Use a dedicated database role, encrypted transport and protected backups. Use the migration and verification steps above for an existing installation. Test restoration and document retention, deletion and access policies. Saved excerpts and exported PDFs can contain personal data.
4. Set request and worker budgets, monitor latency, memory and failures, and test concurrency with representative documents. Keep request bodies, cookies, search queries and uploaded files out of logs. The public demo uses fictional data. The guest analyzer accepts actual private documents.
5. Run [the quality checks](../.github/workflows/quality.yml), then verify registration, a report, deletion and logout with fictional data over HTTPS. Confirm the cookie is Secure and the API docs are disabled. Review dependencies, privacy and abuse controls before exposing registration. Password registration has no separate email verification. There is no password recovery or production monitoring service. For Google verify the production origin and preserve popup and content security headers.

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
| Google frame blocked or sign-in unavailable | Use the same registered web origin, check the public configuration and see [Google troubleshooting](GOOGLE_AUTH_SETUP.md#troubleshooting). |
| HTTP 401 after restarting | Sign in again. If development sessions need to survive restarts, configure a persistent key. |
| HTTP 413 or 422 | Use a readable PDF, DOCX or TXT up to 5 MiB. Maximums are 25 PDF pages, 40,000 resume characters and 16,000 characters per job. For scans, paste OCR text. |
| HTTP 429 | Observe `Retry-After`. Login limits use ten-minute windows per email and per client address. |
| Browser tests cannot start | Build the frontend first. Install Chromium with `npx playwright install chromium` from `frontend` or set `PLAYWRIGHT_CHANNEL=chrome` for an installed Chrome. Ports 4173 and 8010 must be free. |
