# Controlled synthetic retrieval results

32 fictional resumes × 12 jobs. Windows AMD64 · Python 3.12.16 · 2 inference threads.

| Method | P@3 | R@3 | F1@3 | nDCG@3 | MRR | First ms | Median ms | p95 ms | RSS MiB |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| keyword | 0.4792 | 0.8125 | 0.5813 | 0.8214 | 0.9086 | 2.09 | 1.09 | 1.76 | 116.9 |
| tfidf | 0.5000 | 0.8229 | 0.5979 | 0.8037 | 0.8930 | 212.66 | 3.53 | 5.43 | 119.8 |
| semantic | 0.5521 | 0.9323 | 0.6667 | 0.9338 | 0.9792 | 420.57 | 26.57 | 33.17 | 181.9 |
| hybrid | 0.5417 | 0.9271 | 0.6583 | 0.9159 | 0.9688 | 586.22 | 31.78 | 34.9 | 182.8 |

Skill extraction across resumes (micro) — precision 0.9946, recall 0.9158, F1 0.9536.

Semantic inference enabled.

These measurements describe a small authored test suite. See the [protocol and limitations](../README.md).
