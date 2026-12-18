# SkillMatch AI interview practice

Use these as speaking notes. Replace any first-person claim with the part you actually built, tested or can explain. Open the [demo inputs](../../data/samples), [engine](../../backend/app/matching/engine.py) and [measurements](../../evaluation/results/comparison.md) before practicing.

## Three ways to introduce the project

### 30 seconds

“SkillMatch AI helps a job seeker compare one resume with several openings. It shows the skills each role asks for, where the resume provides evidence and what to practice next. The React client calls a FastAPI service that combines explicit skill coverage with TF-IDF and a local sentence transformer. I can show how each signal contributes to a score and explain why that score cannot predict an employer’s decision.”

### 60 seconds

“Job descriptions often mix required tools, optional experience and general responsibilities. My project turns those into an evidence review. I’ll start with the fictional frontend resume. It covers all eight required skills and three of five preferred ones. The report also compares wording and meaning, bringing the estimate to 85%.

The backend parses PDF, DOCX or text, resolves technology aliases and computes four matching approaches. Guests can rank up to three roles and account holders can rank up to ten roles, inspect missing skills and export a PDF. The database keeps derived reports and optional excerpts. In a controlled evaluation of 384 fictional pairs, semantic similarity ranked jobs best by nDCG@3. The hybrid method makes explicit requirements easier to inspect. My next step would be independent relevance judgments across more job families.”

### Two minutes

“Imagine choosing between a frontend job and a full-stack job. A generic similarity number gives little guidance about what to do next. SkillMatch shows a skill list, evidence and a short practice plan alongside the estimated match.

React sends an uploaded file for extraction and shows the returned text for correction. A separate request submits the resume and jobs. FastAPI validates the session and input. Python normalizes Unicode, identifies sections and resolves aliases like Postgres. It handles some ambiguous short names and basic negation. Each skill counts once.

The keyword baseline measures coverage. A fixed TF-IDF vectorizer compares weighted terms and phrases. A pretrained MiniLM encoder runs on the CPU. It splits long texts into overlapping passages, creates unit vectors and compares each job passage with its closest resume passage. The hybrid method gives the largest weight to required skills. It drops unavailable signals and rescales the others.

The app saves structured results per user. Passwords are hashed with Argon2id and sessions can be revoked. The result page and PDF use the same saved values.

The benchmark has 32 fictional resumes and 12 jobs, with graded relevance. Semantic similarity reached 0.9338 nDCG@3 and hybrid reached 0.9159. The examples are small and partly informed by the taxonomy, so I wouldn’t generalize the numbers to real hiring. I’d gather consented examples, use independent reviewers, split by people and job families, and test the design on unfamiliar language before considering a learned ranking model.”

## 42 questions worth rehearsing

### Product and architecture

1. **What decision does this support?** A person can prioritize roles, review overlooked evidence and choose a skill to practice. It cannot determine employability.
2. **Draw the architecture.** Browser → Vite or Nginx → FastAPI → parsers and scoring → SQL. The report service reads a saved result and streams a PDF back through the same API.
3. **Why separate parsing and analysis?** A user can correct reading-order errors before scoring. Pasted resumes skip file handling entirely.
4. **Why FastAPI?** Pydantic supplies input and response contracts. Dependency injection shares account and database setup. The matching functions remain callable without HTTP.
5. **Why are many routes ordinary `def` functions?** They call blocking SQL and CPU libraries. FastAPI can run synchronous handlers in a worker thread. CPU work still needs limits and capacity planning.
6. **Where is the demo data?** [Four fictional text files](../../data/samples) supply a resume and three jobs. The demo scores them and caches the response. An empty account has no analytics.
7. **Why separate React state and TanStack Query?** Editors own temporary text. The query cache represents saved server data, supports refetching and is isolated per account.

### Text processing and matching

8. **How do you keep C# intact?** Strip Markdown prefix characters only at the start, preserve technical punctuation and enforce token boundaries. A regression test covers a line ending in C#.
9. **How does Java stay distinct from JavaScript?** Longest aliases are checked first. The next character after Java cannot be another word character.
10. **How do you handle ambiguity?** Inspect nearby technical terms, section headings, casing and counterexamples such as “500 ml” or “grade C”. Short names remain error-prone.
11. **What about negation?** Remove locally negated resume text from the shared input. “No PHP experience, but built Python tools” keeps Python. Complex scope and double negatives can still fail.
12. **How do you identify priority?** Look for direct qualifiers, nearby cues and headings. Default to required. Explicit required evidence wins if a skill appears in both groups.
13. **What does a keyword match measure?** The fraction of distinct recognized job skills also found in the resume. It is directional, so swapping the documents can change it.
14. **What does a bag of words lose?** It preserves counts but loses order. Bigrams recover short phrases at the cost of more sparse features.
15. **What is IDF?** A rarity weight from a fixed collection. Smooth IDF here is `1 + ln((1 + N)/(1 + df))`. A term in every document gets weight 1.
16. **Why avoid fitting on the submitted jobs?** Adding an unrelated role could otherwise change existing IDF weights and rankings. The reference set also stays separate from benchmark labels.
17. **Why cosine instead of just a dot product?** Dividing by both lengths removes vector-scale effects. For unit vectors the two are identical.
18. **What happens to a zero vector?** Its direction is undefined. If either TF-IDF vector is empty, that component is unavailable. Two nonempty vectors with no overlap score zero.
19. **What makes embeddings different?** Each passage becomes a dense 384-dimensional vector informed by context. Related phrases can align without an exact shared token.
20. **Where is the transformer trained?** The project downloads a pretrained Sentence Transformers export. It performs local inference. Fitting the TF-IDF vocabulary is a separate statistical step.
21. **Why use ONNX and INT8?** They allow CPU inference without a GPU runtime or a full training stack. Quantization can affect numerical precision and hardware support.
22. **What does masked mean pooling do?** Sum real token vectors, divide by the mask count, then normalize. Otherwise padded positions could influence short passages.
23. **Why overlap chunks?** A phrase can span a boundary. A 32-token overlap reduces that risk for 224-token windows. Sampling at most 64 windows bounds work.
24. **Why is semantic aggregation directional?** Each job passage takes its best resume match. Averaging these maxima emphasizes coverage of the job. A longer resume has more chances for a high maximum.
25. **How is the final number calculated?** Required, preferred, all skills, TF-IDF and semantic signals start at 45%, 12%, 10%, 10% and 23%. Sum weighted fractions and divide by active weight, then multiply by 100.
26. **What if the model is unavailable?** Display a warning, leave semantic similarity unavailable and redistribute its weight proportionally. If no signal is usable, request better inputs.
27. **What is double-counted?** All-skill coverage overlaps required and preferred coverage. Text features can also encode those terms. This limits any statistical interpretation of the heuristic.
28. **How are recommendations generated?** Missing requirements come first. Skill and category templates suggest projects, while section evidence drives editing advice. There is no generative model inventing achievements.

### Evaluation

29. **What is a query in the benchmark?** One fictional resume ranked against the same 12 roles. The 384 pairs come from 32 dependent groups, so they are not 384 independent people.
30. **What does nDCG@3 reward?** Higher grades near the top. Use gains `2^grade − 1`, discount by `log₂(rank + 1)` and divide by ideal gain for the same top-three cutoff.
31. **Why report MRR too?** It measures how soon a person sees the first relevant role. Ranks 1 and 2 contribute 1 and 0.5. It ignores later hits.
32. **Why can perfect ranking have P@3 below 1?** If only one job is relevant, one hit in three gives precision 1/3 and recall 1. Metrics are averaged per resume.
33. **Which approach led?** MiniLM led the synthetic nDCG@3 comparison at 0.9338. Hybrid reached 0.9159. Score explanations are a separate product goal from maximizing this ranking metric.
34. **What is skill F1 measuring?** Micro F1 compares extracted canonical names with annotated names. There were 186 true positives, one extra prediction and 16 misses. This measures extraction on the authored examples.
35. **What can distort the evaluation?** Small English technical samples, shared roles, hand-authored labels, taxonomy familiarity and artificial negative cases. The suite has no hiring outcomes.
36. **Why no logistic regression?** There is no independent training set of labeled resume–job pairs. A future study should use separate training, validation and final test groups.
37. **What does 28.45 ms mean?** The measured warm hybrid median for one sample pair over 30 calls on the recorded Windows machine. It excludes upload parsing, HTTP and storage. It is not a production response-time guarantee.

### Reliability and operations

38. **What is in the session cookie?** A signed random token. The database holds a digest and expiry. Logout removes the session, and changing the password revokes other sessions.
39. **How is one user’s report separated from another’s?** Database queries filter by account and report ID, including deletion and PDF export. The browser remounts the workspace when identity changes.
40. **What can still contain personal information?** The editable text, short saved evidence, user-entered labels, backups and downloaded PDFs. Contact filtering is incomplete. A user can disable future clips and delete reports.
41. **How do you verify behavior across layers?** Pytest covers scoring and API contracts. Vitest checks the UI. Playwright performs complete browser journeys and responsive checks. GitHub also exercises PostgreSQL and the built containers.
42. **What changes before a public deployment?** Configure HTTPS, secrets, trusted origins, shared storage, migrations, backups and monitoring. Measure throughput before adding workers because each process loads its own model.

## Follow-ups to practice independently

- **What if stuffing wins?** Handwrite two examples with identical skill lists and different project evidence. Predict the score, measure it and propose an evidence-quality feature. Keep a separate evaluation split.
- **What if a job needs either Python or Java?** Explain why today’s set coverage can overstate the gap. Design an “any of” group and decide what evidence the UI should show.
- **What if two methods tie?** Check the [benchmark’s](../../evaluation/benchmark.py) alphabetical tie break against the app’s stable input ordering. Explain how ties can affect top-three metrics.

## Coding exercises

1. Reimplement cosine from memory. Test identical, disjoint, opposite, zero and unequal-length vectors. Compare with [the example](../learning/examples/cosine.py).
2. Write an alias and two boundary tests. Check that an unrelated word stays unmatched in both extraction and TF-IDF.
3. Write an independent test for `combine` when only required coverage and semantic similarity are present. Verify the weights sum to one.
4. Implement reciprocal rank for a list of grades without NumPy. Test an empty list and a list with no relevant job before comparing with the protocol.
5. Add a filter for roles with at least one missing required skill. Decide where to filter so pagination totals stay correct, then test account isolation.

## Honest AI-assisted development

A precise explanation is “I defined the product goals and used Codex to implement and test the initial system, including much of the UI, backend, evaluation and documentation. I’m learning the implementation by tracing requests and reproducing the results.” Add only the reviews, experiments and changes you personally completed. If asked what you wrote unaided, show one of the exercises you solved and explain your own decisions. Avoid claiming model training, production users or independent authorship.
