"""Verify relative Markdown links, screenshot references and the README results table."""

import json
import re
from pathlib import Path
from urllib.parse import unquote, urlsplit

ROOT = Path(__file__).resolve().parents[1]
LINK = re.compile(r"""(?:\]\(|(?:src|href)=["'])([^)"'\s]+)""")
COLUMNS = ("precision_at_3", "recall_at_3", "f1_at_3", "ndcg_at_3", "mrr", "median_ms")


def check_links():
    sources = list(ROOT.glob("*.md"))
    for directory in ("docs", "data", "evaluation"):
        sources.extend((ROOT / directory).rglob("*.md"))
    count = 0
    for source in sources:
        for href in LINK.findall(source.read_text(encoding="utf-8")):
            parts = urlsplit(href)
            if parts.scheme or parts.netloc:
                continue
            target = (source.parent / unquote(parts.path)).resolve() if parts.path else source
            if not target.is_relative_to(ROOT) or not target.exists():
                raise ValueError(f"Invalid local link in {source.name}: {href}")
            if parts.fragment:
                headings = re.findall(r"^#+ (.+)$", target.read_text(encoding="utf-8"), re.M)
                anchors = [re.sub(r"[^\w -]", "", h.lower()).replace(" ", "-") for h in headings]
                if parts.fragment not in anchors:
                    raise ValueError(f"Missing heading in {source.name}: {href}")
            count += 1
    print(f"Checked {count} relative references in {len(sources)} Markdown files.")


def check_table():
    readme = (ROOT / "README.md").read_text(encoding="utf-8").replace("**", "")
    report = json.loads((ROOT / "evaluation/results/benchmark.json").read_text(encoding="utf-8"))
    labels = {"keyword": "Keyword", "tfidf": "TF-IDF", "semantic": "MiniLM", "hybrid": "Hybrid"}
    for method, row in report["models"].items():
        values = [f"{row[key]:.4f}" if key != "median_ms" else f"{row[key]:.2f}" for key in COLUMNS]
        expected = "| " + " | ".join([labels[method], *values]) + " |"
        if expected not in readme:
            raise ValueError(f"Update the README benchmark row for {method}.")
    print("README benchmark rows match the committed measurements.")


if __name__ == "__main__":
    check_links()
    check_table()
