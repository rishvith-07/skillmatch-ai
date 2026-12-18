# How a match becomes a number

The engine asks which job skills appear in a resume and how similar the two texts are. Those questions have different answers. Read the [sample inputs](../../data/samples) alongside the examples below.

## 1 · Normalize terms and measure coverage

[Text cleanup](../../backend/app/nlp/text.py) normalizes Unicode and whitespace. [Skill extraction](../../backend/app/nlp/skills.py) looks for the longest valid alias at a token boundary. `Postgres` becomes `PostgreSQL`, `C#` survives punctuation cleanup and `JavaScript` does not imply `Java`. Context helps distinguish a programming language from “vitamin C”. Local rules remove some negated clauses and detect required and preferred cues.

A Python dictionary maps each canonical skill to one evidence snippet, favoring projects and experience. Let **R** and **J** be sets of recognized resume and job skills.

**Coverage = |R ∩ J| / |J|**. If the job lists Python, SQL and Git and the resume names Python and Git, coverage is 2/3. Repeating Git ten times adds nothing. An empty job set has undefined coverage. This is different from matching zero of three.

> Interview answer · A set gives an auditable baseline and ignores repetition. A taxonomy misses unfamiliar tools and mentions alone cannot establish proficiency.

## 2 · Vectors, counts and cosine

A bag of words counts tokens in a shared order. For `[Python, SQL, Docker]`, the phrases “Python SQL” and “SQL Docker” give **a = [1,1,0]** and **b = [0,1,1]**. The dot product adds entrywise products, so **a · b = 1**. Each length is √2.

**cos(a,b) = (a · b) / (‖a‖ × ‖b‖) = 1/2**.

A doubled vector points in the same direction. A zero vector has no direction and the application marks that signal unavailable. In NumPy, `a @ b` computes a vector dot product and `np.linalg.norm(a)` gives its length. For unit vectors, the dot product already equals cosine. Try [cosine.py](examples/cosine.py).

> Interview answer · Raw counts reward length. Cosine compares direction, though a bag of words still loses word order and context.

## 3 · Give distinctive words more weight

[lexical.py](../../backend/app/matching/lexical.py) fits a scikit-learn vectorizer once on 176 [O*NET® reference rows](../../data/README.md) and eight category lists. The resulting 7,000 features include single tokens and adjacent pairs. The custom tokenizer protects technology names before removing English stop words. New resumes and jobs use `transform` with those same features.

For a term occurring **c > 0** times, with document frequency **df** among **N** reference documents, the unnormalized weight is

```text
TF  = 1 + ln(c)
IDF = 1 + ln((1 + N) / (1 + df))
weight = TF × IDF
```

Absent terms get zero. Normalize each vector to unit length, then compute cosine. The logarithm limits the benefit of repetition.

In [tfidf.py](examples/tfidf.py), Python appears in all three documents, so IDF is 1. SQL appears in one, so IDF is 1 + ln(2) ≈ 1.693. Two SQL mentions weigh about 2.867 before normalization. An unseen word such as pandas has no column in this tiny example.

> Interview answer · TF-IDF is fast, sparse and inspectable. A fixed vocabulary keeps a score independent of other jobs in the batch, but a paraphrase can have little lexical overlap.

## 4 · Encode meaning locally

“Built a service to retrieve similar articles” and “implemented semantic document search” share few words. A pretrained transformer uses attention to represent each token in the context of the surrounding tokens. MiniLM produces context-sensitive vectors. The app runs an INT8 ONNX export on the CPU, with no fine-tuning.

[semantic.py](../../backend/app/matching/semantic.py) processes up to 224 content tokens at a time with 32 tokens of overlap. It adds special tokens and pads batches of up to eight windows. For each window, multiply token vectors by a 0/1 attention mask, sum and divide by the number of real tokens. With `[1,0]`, `[0,1]` and padding, the mean is `[0.5,0.5]`. L2 normalization gives approximately `[0.707,0.707]`. The actual window has 384 coordinates.

For **j** job windows and **r** resume windows, `job @ resume.T` creates a **j × r** cosine matrix. Take the maximum per job row, average the maxima and clip to [0,1]. For rows `[0.8,0.2]` and `[0.1,0.6]` the result is 0.7.

> Interview answer · Best-window pooling can recover a relevant project near the end of a resume. Long resumes also have more chances for a high maximum. Sampling up to 64 windows bounds cost and can skip evidence.

## 5 · Combine only available signals

[engine.py](../../backend/app/matching/engine.py) uses human-chosen weights. With signals **s** in [0,1] and available indices **A**, the estimate is **100 × Σ(wᵢsᵢ) / Σwᵢ**, summing over **A**. The [comparison script](examples/compare.py) reproduces this example.

| Frontend Engineer demo | Score | Weight | Points |
|---|---:|---:|---:|
| Required skills | 8/8 | 45% | 45.000 |
| Preferred skills | 3/5 | 12% | 7.200 |
| All recognized skills | 11/13 | 10% | 8.462 |
| TF-IDF cosine | ≈64.3% | 10% | 6.435 |
| Semantic similarity | ≈77.8% | 23% | 17.892 |
| **Estimated compatibility** | | | **85.0** |

The total uses unrounded inputs. Without MiniLM, the other weights sum to 0.77 and the result becomes about 87.1%. A missing signal can move the total in either direction. Compare reports with the same available components when possible.

> Interview answer · Coverage appears in three correlated signals by design. Explicit requirements have priority. These weights are heuristics and no employer outcome calibrates the result.

## 6 · Evaluate ranking separately

The [protocol](../../evaluation/README.md) grades 12 job descriptions for each of 32 fictional profiles. Suppose two jobs are relevant and the first three results have grades **[0,3,2]**. Precision@3 is 2/3, recall@3 is 2/2, F1@3 is 0.8 and reciprocal rank is 1/2. MRR averages reciprocal ranks. nDCG gives more credit for putting higher grades near the top by dividing discounted gain by the ideal order’s gain.

Skill extraction has different ground truth. The [run](../../evaluation/results/benchmark.json) found 186 correct mentions among 187 predicted and 202 labeled. Micro F1 is **2 × 186 / (187 + 202) = 0.9563**. Ranking nDCG@3 was highest for semantic similarity at 0.9338. A small authored suite cannot measure real hiring success.

> Interview answer · For learned weights I would collect consented, independently graded pairs, separate people and job families across splits, tune on validation data, then report once on an untouched test set.
