"""Reproduce the fixed IDF reference sample, independently of evaluation or app data."""

import csv
import hashlib
from collections import defaultdict
from pathlib import Path
from urllib.request import urlopen

ROOT = Path(__file__).resolve().parents[1]
SOURCE = "https://www.onetcenter.org/dl_files/database/db_31_1_csv/"
CHECKSUMS = {
    "occupation_data": "a09eae1d6609686e44e05b7290993a1c8b523d8ca224bc0eedc194c855c3ee02",
    "software_skills": "74d3f02019cac94044b066a70c04acad15e051d8921516d78f63f5c4124d393a",
}


def rows(name: str):
    path = ROOT / ".local" / "onet" / f"{name}.csv"
    if not path.exists():
        path.parent.mkdir(parents=True, exist_ok=True)
        with urlopen(SOURCE + path.name, timeout=90) as response:
            path.write_bytes(response.read())
    if hashlib.sha256(path.read_bytes()).hexdigest() != CHECKSUMS[name]:
        raise ValueError(f"Unexpected data revision in {path}. Check the 31.1 release.")
    with path.open(encoding="utf-8-sig", newline="") as stream:
        yield from csv.DictReader(stream)


def main():
    tech = defaultdict(set)
    for row in rows("software_skills"):
        if row["In Demand"] == "Y" or row["Hot Technology"] == "Y":
            tech[row["O*NET-SOC Code"]].add(row["Workplace Example"])
    lines = []
    for row in rows("occupation_data"):
        code = row["O*NET-SOC Code"]
        if code.startswith(("15-", "17-", "13-", "11-30", "27-10")):
            text = row["Title"] + ". " + row["Description"] + " " + ", ".join(sorted(tech[code]))
            lines.append(" ".join(text.split()))
    with (ROOT / "data" / "reference.txt").open("w", encoding="utf-8", newline="\n") as stream:
        stream.write("\n".join(lines) + "\n")
    print(f"Wrote {len(lines)} reference occupations.")


if __name__ == "__main__":
    main()
