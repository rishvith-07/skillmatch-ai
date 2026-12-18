<p align="center">
  <img src="frontend/public/mark.svg" width="58" alt="">
</p>
<h1 align="center">SkillMatch AI</h1>
<p align="center"><strong>Compare a resume with real job requirements. See the evidence behind each match.</strong></p>
<p align="center">
  <a href="https://github.com/rishvith-07/skillmatch-ai/actions/workflows/quality.yml"><img src="https://github.com/rishvith-07/skillmatch-ai/actions/workflows/quality.yml/badge.svg?branch=main" alt="Quality checks on main"></a>
</p>

[Quick start](#quick-start) · [Screenshots](#inside-the-workspace) · [Matching](#how-matching-works) · [Benchmark](#measured-results) · [Deployment](docs/DEPLOYMENT.md) · [Learning guide](docs/learning/START_HERE.md)

![SkillMatch AI landing page with the live fictional resume demo and its required, preferred and semantic scores](docs/screenshots/home.png)

Two openings can have similar titles and very different requirements. SkillMatch AI helps a job seeker see which skills are already documented, which ones are missing and which gaps to tackle first. It runs locally on a CPU without a paid API key.

**What does 85% mean?** In the [fictional demo](data/samples), Maya’s resume mentions all eight required skills and three of five preferred skills for a frontend role. GraphQL and Cypress are the gaps. Text similarity contributes the rest of the estimate. The number describes document alignment. It cannot predict a hiring decision or reproduce an employer’s ATS score.

## Quick start

Install Git, **Python 3.12** with pip and venv, and **Node.js 24** with npm. Clone once, then start from the project root.

```sh
git clone https://github.com/rishvith-07/skillmatch-ai
cd skillmatch-ai
```

| Environment | Start | Open |
|---|---|---|
| Windows PowerShell | `.\scripts\start.ps1` | [Local app](http://127.0.0.1:5173) |
| Linux | `python3.12 scripts/dev.py` | [Local app](http://127.0.0.1:5173) |
| Docker with a Linux engine | `docker compose up --build` | [Container app](http://127.0.0.1:8080) |

The [launcher](scripts/dev.py) creates a project virtual environment, installs [pinned Python dependencies](backend/constraints.txt) and [locked frontend packages](frontend/package-lock.json), verifies the optional MiniLM download and starts both servers. The first run needs internet access. No `.env` is required locally. Use `-Check` on Windows or `--check` on Linux for a startup test that exits. Use `-Baseline` or `--baseline` to skip model setup. See [installation and troubleshooting](docs/DEPLOYMENT.md) for configuration, ports and Docker options.

**Try it in two minutes.** Open **Try live demo**, switch between the three fictional roles and inspect the source texts. Then register a local test account and choose **New analysis → Use a sample**. Open a skill gap, compare another role and export a PDF. The [sample files](data/samples) also work as manual inputs.

## Inside the workspace

| [Dashboard](docs/screenshots/dashboard.png) | [Mobile results](docs/screenshots/mobile.png) |
|---|---|
| <img src="docs/screenshots/dashboard.png" width="670" alt="Dark dashboard with five saved analyses and a chart of missing skills"> | <img src="docs/screenshots/mobile.png" width="188" alt="Mobile match report and score breakdown"> |

[Open the full desktop analysis](docs/screenshots/results.png). Screenshots come from browser tests against the running API with a fictional account.

- **Analyze** an editable PDF, DOCX, TXT or pasted resume. Uploads are limited to 5 MiB, PDFs to 25 pages, resumes to 40,000 characters and job descriptions to 16,000. Scanned PDFs need OCR or pasted text.
- **Review evidence** for required and preferred skills. Expand score contributions, filter gaps and choose a practice project. Add experience to a resume only when it is truthful.
- **Compare two to six jobs** against one resume. Sort the table, inspect individual gaps and open the saved report behind each row.
- **Track your work** with account-specific trends, search, filters, export, deletion, profile editing and evidence preferences. New accounts start empty.
- **Explore the methods** through an interactive benchmark and a separate comparison for your own document. Light and dark themes support keyboard interaction and reduced motion.

## Architecture

```mermaid
flowchart LR
  Browser["React + TypeScript"] --> Proxy["Vite in dev / Nginx in Docker"]
  Proxy --> API["FastAPI + Pydantic"]
  API --> Auth["Accounts and sessions"]
  API --> Parse["PDF / DOCX / TXT extraction"]
  API --> NLP["Normalize + resolve skills"]
  NLP --> Keyword["Skill coverage"]
  NLP --> Sparse["TF-IDF cosine"]
  NLP --> Dense["MiniLM on CPU"]
  Keyword --> Score["Weighted score + advice"]
  Sparse --> Score
  Dense --> Score
  Auth --> DB[("SQLite / PostgreSQL")]
  Score --> DB
  DB --> PDF["ReportLab PDF"]
  PDF --> API
```

| Layer | Implementation |
|---|---|
| [Client](frontend/src) | React 19, TypeScript, Vite, Tailwind CSS, Radix UI, Geist, Motion, Lucide, Recharts, React Router, TanStack Query, React Hook Form and Zod |
| [API](backend/app) | Python, FastAPI, Pydantic, SQLAlchemy, SQLite or psycopg, Argon2id and signed revocable sessions |
| [Analysis](backend/app/matching) | pypdf, defusedxml, NumPy, scikit-learn, Hugging Face Tokenizers, a quantized Sentence Transformers model and ONNX Runtime |
| [Quality](.github/workflows/quality.yml) | Pytest, Ruff, ESLint, TypeScript, Vitest, Playwright, axe, Docker Compose and GitHub Actions |

## How matching works

1. [Normalize](backend/app/nlp/text.py) Unicode and spacing, recognize headings and remove common contact patterns. [Resolve](backend/app/nlp/skills.py) aliases against a [218-skill taxonomy](data/taxonomy/skills.tsv). Preserve terms such as C++, C#, .NET and CI/CD. Use local context, priority cues and limited negation handling.
2. [Keyword coverage](backend/app/matching/lexical.py) counts distinct job skills found in the resume. TF-IDF compares weighted unigrams and bigrams with cosine similarity. The vectorizer fits on 176 [O*NET® occupation rows](data/README.md) plus eight skill-category lists, independently of the submitted jobs.
3. [Semantic similarity](backend/app/matching/semantic.py) runs pretrained all-MiniLM-L6-v2 locally. It pools masked token vectors into normalized 384-dimensional passage vectors. Each job passage contributes its best resume cosine. The model is loaded once per active configuration.
4. [Hybrid scoring](backend/app/matching/engine.py) assigns 45% to required coverage, 12% to preferred coverage, 10% to all-skill coverage, 10% to TF-IDF and 23% to semantic similarity. Signals are fractions. The estimate is `100 × sum(weight × signal) / sum(available weights)`.

The weights are heuristics. Coverage signals overlap intentionally. Missing components appear as unavailable and receive no weight. A measured zero still counts. If the model is absent, the UI explains the fallback. If no signal is usable, the API requests clearer inputs. See the [worked example](docs/learning/ML_FOUNDATIONS.md).

## Measured results

**Controlled synthetic evaluation** · 32 fictional resumes × 12 jobs = 384 pairs. The first five columns after method are retrieval metrics averaged by resume. Warm latency is the median of 30 scoring calls on one sample pair, without HTTP, file parsing or SQL.

| Method | P@3 | R@3 | F1@3 | nDCG@3 | MRR | Warm ms |
|---|---:|---:|---:|---:|---:|---:|
| Keyword | 0.4792 | 0.8125 | 0.5813 | 0.8214 | 0.9086 | 1.43 |
| TF-IDF | 0.5000 | 0.8229 | 0.5979 | 0.8037 | 0.8930 | 3.02 |
| MiniLM | 0.5521 | 0.9323 | 0.6667 | **0.9338** | 0.9792 | 24.97 |
| Hybrid | 0.5417 | 0.9271 | 0.6583 | 0.9159 | 0.9688 | 28.45 |

MiniLM led the ranking comparison. The hybrid score exposes required-skill gaps and their contributions. Skill extraction measured separately reached **0.9563 micro F1** with 186 correct mentions, 187 predictions and 202 labels.

The cases are small, English-language and technology-focused. The taxonomy informed their construction. Labels are authored relevance judgments with no observed hiring outcomes or independent supervised training split. Timing varies by hardware. See the [protocol](evaluation/README.md), [full table with cold latency, p95 and memory](evaluation/results/comparison.md) and [machine-readable results](evaluation/results/benchmark.json).

## API example

Open [OpenAPI docs](http://127.0.0.1:8000/api/docs) in development. After registering through the UI, use the activated project environment and a local test account. This example signs in and saves **one** report from the built-in demo. It never puts a password in source code.

```python
from getpass import getpass
import httpx

with httpx.Client(base_url="http://127.0.0.1:8000/api/", headers={"X-SkillMatch": "1"}, timeout=60) as client:
    login = client.post("auth/login", json={"email": input("Email "), "password": getpass()})
    login.raise_for_status()
    demo = client.get("demo").raise_for_status().json()
    body = {"resume": demo["resume"], "job": demo["examples"][0]["job"]}
    result = client.post("analyses", json=body).raise_for_status().json()
    print(result["role"], result["score"], result["interpretation"])
    client.post("auth/logout", json={}).raise_for_status()
```

| Endpoint under `/api` | Purpose |
|---|---|
| `GET /health`, `/demo`, `/models` | Public health, computed demo and recorded benchmark |
| `POST /auth/register`, `/auth/login`, `/auth/logout` | Create, start or end an account session |
| `POST /parse`, `/skills` | Multipart field `file` or JSON with `text` and optional `job` boolean |
| `POST /analyses`, `/compare` | Supply a resume with one `job` or a list of `jobs`. Successful analyses are saved. |
| `GET /dashboard`, `/analyses`, `/analyses/{id}` | Account aggregates, paginated history and a single result |
| `GET /analyses/{id}/report`, `DELETE /analyses/{id}` | Export a PDF or delete one owned report |

## Verify changes

After the launcher prepares dependencies, activate the environment with `.\.venv\Scripts\Activate.ps1` on Windows or `source .venv/bin/activate` on Linux.

```sh
python -m pip check
ruff check backend scripts evaluation docs/learning/examples
ruff format --check backend scripts evaluation docs/learning/examples
python -m pytest -q
python scripts/check_docs.py
python -m evaluation.benchmark --output .local/trial
cd frontend
npm run lint
npm test
npm run build
npx playwright install chromium
npm run e2e
```

The browser suite checks 14 page states at 1440, 1280, 768 and 390 px in both themes, with automated accessibility checks on desktop light and mobile dark. Additional tests cover the full account workflow, file upload, rankings, report export, deletion, redirects and logout across tabs. Automated scans cannot establish full accessibility conformance.

## Privacy and deployment

The application processes documents on its server. The upload is closed after extraction. The database saves account information, role and company labels, derived results and, by default, short evidence snippets. Disable excerpts for future analyses in Settings. Delete earlier reports separately. Drafts can remain in the open workspace for comparison. Contact filtering can miss personal details. Review text before uploading and protect exported files.

Credentials use Argon2id hashes. Sessions use signed HttpOnly cookies, server-side expiry and revocation. Writes require the client header and approved browser origins. The [deployment guide](docs/DEPLOYMENT.md) covers HTTPS, keys, persistence, rate limits and troubleshooting. The repository supplies a local stack and CI checks. Hosting is a separate step.

## Learn and extend

[Start here](docs/learning/START_HERE.md) · [ML foundations](docs/learning/ML_FOUNDATIONS.md) · [Trace one request](docs/learning/PROJECT_WALKTHROUGH.md) · [Interview practice](docs/interview/INTERVIEW_PREP.md) · [Resume bullets](docs/interview/RESUME_BULLETS.md)

Useful next experiments include independently graded role families, explicit alternatives such as “Python or Java”, multilingual skill aliases and optional OCR. Production operations would also benefit from versioned migrations and load tests on representative hardware.

## License

The project code uses the original [MIT license](LICENSE). The adapted O*NET® data and the pretrained MiniLM model retain [separate licenses and attribution](data/README.md).
