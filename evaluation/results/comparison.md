# Controlled synthetic retrieval results

32 fictional resumes × 12 jobs. Windows AMD64 · Python 3.12.16 · 2 inference threads.

| Method | P@3 | R@3 | F1@3 | nDCG@3 | MRR | First ms | Median ms | p95 ms | RSS MiB |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| keyword | 0.4792 | 0.8125 | 0.5813 | 0.8214 | 0.9086 | 1.81 | 1.43 | 1.78 | 117.2 |
| tfidf | 0.5000 | 0.8229 | 0.5979 | 0.8037 | 0.8930 | 175.79 | 3.02 | 4.62 | 120.3 |
| semantic | 0.5521 | 0.9323 | 0.6667 | 0.9338 | 0.9792 | 355.3 | 24.97 | 30.1 | 181.1 |
| hybrid | 0.5417 | 0.9271 | 0.6583 | 0.9159 | 0.9688 | 495.01 | 28.45 | 34.4 | 184.2 |

Skill extraction across resumes (micro) — precision 0.9947, recall 0.9208, F1 0.9563.

Semantic inference enabled.

These measurements describe a small authored test suite. See the [protocol and limitations](../README.md).
