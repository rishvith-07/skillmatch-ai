# Follow one analysis through the stack

Start with the [sample resume](../../data/samples/resume.txt) and [frontend role](../../data/samples/frontend.txt). Run the app, open the browser’s Network panel and use fictional data for this exercise. The request bodies contain the text you submit.

## 1 · Enter the workspace

[App.tsx](../../frontend/src/App.tsx) maps paths to React pages. The public demo calls `GET /api/demo`. Its three scores come from the same engine used for signed-in analyses. A cache avoids recomputing this fixed example on every visit.

[Auth.tsx](../../frontend/src/pages/Auth.tsx) uses React Hook Form for field state and Zod for browser validation. [accounts.py](../../backend/app/api/accounts.py) validates independently with Pydantic. On registration the server hashes the password with Argon2id and issues a signed, expiring HttpOnly cookie. The [session helper](../../backend/app/core/auth.py) keeps a digest of a random token in SQL. Removing that row makes logout effective before the cookie expires.

[Google sign-in](../GOOGLE_AUTH_SETUP.md) uses a popup with a one-use challenge. The [verification endpoint](../../backend/app/api/google.py) checks the Google ID token, looks up the stable provider subject and issues the same application session. Connecting a password account requires signing in, confirming the password and verifying the matching Google identity.

[Workspace.tsx](../../frontend/src/layouts/Workspace.tsx) checks the session before showing private routes. Its query cache and draft belong to the current account. A change of user ID remounts that part of the React tree. The server checks ownership again on every private read or write.

## 2 · Turn a file into editable text

[Editors.tsx](../../frontend/src/components/Editors.tsx) sends a multipart upload to [`POST /api/parse`](../../backend/app/api/documents.py). A pasted resume skips this request.

- The server checks size and format, then runs [PDF or Word extraction](../../backend/app/parsers/documents.py) in a short-lived process with a timeout. TXT uses a direct decoder.
- The result contains text, character count and detected headings. Check reading order in the editor, especially for two-column PDFs.
- The upload is closed after parsing. An image-only PDF needs OCR elsewhere or pasted text.

## 3 · Submit a typed request

[Analyze.tsx](../../frontend/src/pages/Analyze.tsx) holds the draft in React state. The [HTTP helper](../../frontend/src/services/api.ts) submits a same-origin JSON request with `X-SkillMatch: 1`. The browser supplies the cookie. Inspect the contract in [schemas.py](../../backend/app/schemas.py).

```json
{
  "resume": "Projects: Built a Python service with SQL and Git.",
  "job": {
    "role": "API developer",
    "description": "Required: Python and SQL. Preferred: Docker."
  }
}
```

[main.py](../../backend/app/main.py) checks origin and request size. FastAPI injects the current account and a database session into the endpoint. A `yield` dependency makes cleanup run when the request finishes. Invalid input produces a structured error, for example HTTP 422 for too little readable text.

## 4 · Calculate and save

In [analyses.py](../../backend/app/api/analyses.py), `save_matches` calls [evaluate](../../backend/app/matching/engine.py). Follow the Python values through these steps.

| Python concept | Why it appears here |
|---|---|
| Frozen dataclass | A `Document` groups cleaned text, a skill dictionary and section headings. |
| Generator | `sections` yields one heading and line at a time. |
| Sets and dictionaries | Deduplicate canonical mentions and look up evidence by skill name. |
| Decorator | `lru_cache` reuses the fitted vocabulary and loaded model. Private inputs are outside those caches. |
| NumPy matrix product | Compare every job window with every resume window in one operation. |
| `zip(..., strict=True)` | A length mismatch between jobs and scores becomes a visible error. |
| Pydantic model | Each result carries component values, weights, evidence, advice and warnings. |

In the example, Python and SQL cover both required skills. Docker is a preferred gap. The [worked calculation](ML_FOUNDATIONS.md) explains why the final score also depends on the other signals.

[SQLAlchemy](../../backend/app/models.py) maps users, sessions, rate-limit buckets and analyses to tables. A saved analysis includes the user ID, labels, timestamp, score and structured JSON. It can include short evidence clips. Source documents are excluded. A signed-in comparison reuses the resume for two to ten jobs and commits all reports together. Favorite flags and roadmap steps belong to those saved reports.

[Guests](../../backend/app/api/guest.py) can compare two or three jobs using the same matching function. A signed report stays in [tab memory](../../frontend/src/services/guest.ts). The server checks its signature, age and browser cookie before exporting the PDF or saving after sign-in. The save request must confirm the destination account.

## 5 · Read, explain and export

TanStack Query updates the cached result and marks the dashboard and history stale. [Results.tsx](../../frontend/src/pages/Results.tsx) reads the report ID from the URL. [ResultsUI.tsx](../../frontend/src/components/ResultsUI.tsx) draws the breakdown and [explain.py](../../backend/app/matching/explain.py) turns gaps into practice tasks. A comparison bookmark contains report IDs, so the server still verifies access after refresh.

The [report service](../../backend/app/services/reports.py) builds an A4 PDF in memory from the authorized saved result. Exporting later does not rerun the model. Removing a saved analysis removes future access through the app. Copies already downloaded remain with you.

## 6 · Prove a change works

1. Start with a focused test in [backend/tests](../../backend/tests). Use `python -m pytest -q backend/tests/test_analyses.py` to exercise the lifecycle with disposable accounts.
2. Run `npm test` in `frontend` to check component behavior. Run `npm run build` before `npm run e2e`. [Playwright](../../frontend/tests) exercises the built client with a temporary API database.
3. Compare new measurements with [the saved benchmark](../../evaluation/results/comparison.md). Use `python -m evaluation.benchmark --output .local/trial` to preserve the reference run.
4. In [Compose](../../docker-compose.yml), Nginx serves built assets and forwards `/api/` to FastAPI. The API reads the same data and model files as the local runner. See [deployment](../DEPLOYMENT.md) for environment settings and operational limits.
