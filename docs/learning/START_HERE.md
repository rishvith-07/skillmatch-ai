# Start with one match

Your first goal is to explain why the sample resume earns **85.0%** for Frontend Engineer. You already know enough Python to follow the calculation.

## 1 · Use the product

Follow the [quick start](../../README.md#quick-start). On the homepage, choose **Explore Live Demo** and open **Source texts**. Compare [Maya’s fictional resume](../../data/samples/resume.txt) with the [frontend job](../../data/samples/frontend.txt). Change the job to Data Engineer. Which parts of her experience still help?

For a full run, register a local test account. Upload `resume.txt`, paste the frontend job, analyze, open a gap, export a PDF and reopen the saved result from History. Try turning off evidence in Settings before a second run. The earlier report still has its excerpts.

## 2 · Run three small programs

Use a second terminal at the repository root. Activate the environment the launcher created.

| PowerShell | Linux |
|---|---|
| `.\.venv\Scripts\Activate.ps1` | `source .venv/bin/activate` |

If activation is unavailable on Windows, replace `python` with `.\.venv\Scripts\python.exe`.

```sh
python docs/learning/examples/cosine.py
python docs/learning/examples/tfidf.py
python docs/learning/examples/compare.py
python docs/learning/examples/compare.py --baseline
```

- [Cosine](examples/cosine.py) prints `0.500`. Double every entry in the resume vector. Explain why the answer stays the same.
- [TF-IDF](examples/tfidf.py) gives `sql` more weight than `python`. Add SQL to all three reference documents and predict its new IDF.
- [Compare](examples/compare.py) uses the application code and three sample jobs. Disable MiniLM and find the new weight of required skills. It rises from 45% to about 58.4% because the available weights sum to 77%.

The first two need only Python. The third uses the project packages, local reference text and optional model. None needs a running server.

## 3 · Read in this order

1. [ML foundations](ML_FOUNDATIONS.md) explains the numbers with worked examples.
2. [Project walkthrough](PROJECT_WALKTHROUGH.md) follows one request through React, FastAPI, SQL and PDF export.
3. [Evaluation protocol](../../evaluation/README.md) explains why a higher rank on fictional roles cannot establish hiring success.
4. [Interview practice](../interview/INTERVIEW_PREP.md) includes questions and exercises. Use the [resume bullets](../interview/RESUME_BULLETS.md) only when you can reproduce and explain the work.

**First independent change** · Add an unambiguous alias to [skills.tsv](../../data/taxonomy/skills.tsv). Write one test that recognizes it and another that rejects a similar word. Run `python -m pytest -q backend/tests/test_skills.py`, then explain how the alias affects both keyword coverage and TF-IDF.
