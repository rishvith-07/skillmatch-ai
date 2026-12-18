"""Resolve mentions with longest-alias boundaries, local cues and modest negation handling."""

import csv
import re
from dataclasses import dataclass
from typing import Literal

from app.core.config import ROOT
from app.nlp.text import normalize, sections, without_contacts
from pydantic import BaseModel


def taxonomy():
    categories, aliases = {}, {}
    with (ROOT / "data/taxonomy/skills.tsv").open(encoding="utf-8") as stream:
        for row in csv.DictReader(stream, delimiter="\t"):
            name = row["name"]
            categories[name] = row["category"]
            for alias in [name, *row["aliases"].split("|")]:
                if alias != "-":
                    key = alias.casefold()
                    if key in aliases and aliases[key] != name:
                        raise ValueError(f"Ambiguous taxonomy alias: {alias}")
                    aliases[key] = name
    return categories, aliases


CATEGORIES, ALIASES = taxonomy()
SKILLS = re.compile(
    r"(?<![\w+#])(?:"
    + "|".join(map(re.escape, sorted(ALIASES, key=len, reverse=True)))
    + r")(?:(?![\w+#])|(?<=C\+\+)(?=\d{2}\b)|(?<=C#)(?=\d{1,2}\b)|(?<=\.NET)(?=\d{1,2}\b))",
    re.I,
)
REQUIRED = re.compile(
    r"\b(?:required|requirements?|must[- ]have|must|mandatory|essential|minimum|core skills|need(?:ed)?|what you.ll need|qualifications|responsibilities)\b",
    re.I,
)
PREFERRED = re.compile(
    r"\b(?:preferred|desirable|optional|nice[- ]to[- ]haves?|bonus|a plus|an advantage|good to have|ideally|not required|would be great|a bonus|extra credit)\b",
    re.I,
)
PRIORITY_CUE = re.compile(
    rf"(?P<preferred>{PREFERRED.pattern})(?:\s+(?:qualifications|requirements?))?"
    rf"|(?P<required>{REQUIRED.pattern})",
    re.I,
)
NEGATED = re.compile(
    r"\b(?:no|never|without|lack(?:s|ing)?|unfamiliar with|not (?!only\b)|haven't|have not|do not|don't|no hands-on|no prior|yet to)\b",
    re.I,
)
BREAK = re.compile(r"(?i)(?:[;•]|\.\s+|\s+(?:but|however|although|while)\s+)")
RESUME_AFFIRMATIVE = re.compile(
    r",\s+(?=(?:I\s+)?(?:built|created|developed|implemented|used|wrote|deployed|proficient in|experienced in)\b)",
    re.I,
)
TECH_CONTEXT = re.compile(
    r"(?i)\b(?:proficien\w*|knowledge|experience|engineer\w*|coding|languages?|systems?|program\w*|skills?|developer|embedded|software|firmware|compiler|statistics|data|wrote|using|models?|pipelines?|algorithms?|built|written|services?|backend|apis?|projects?|required|preferred|technologies|stack|code|scripts?)\b"
)
DIRECTIVE = re.compile(
    r"^(?:technical )?(?:requirements?|required|must[- ]haves?|preferred|nice[- ]to[- ]haves?|desirable|optional|bonus|responsibilities|qualifications|what you.ll need|core|mandatory|minimum|essential)(?:\s+(?:skills?|requirements?|qualifications|experience|technologies|tools))?\s*[:\-]?",
    re.I,
)
PERSON_NAME = re.compile(r"^[A-Z][a-z]{1,24}(?:\s+[A-Z][a-z]{1,24}){1,3}$")
ROLE_WORD = re.compile(
    r"(?i)engineer|developer|designer|scientist|manager|architect|analyst|director|lead|administrator|consultant|specialist|programmer|intern|student|researcher"
)


class Mention(BaseModel):
    name: str
    category: str
    section: str
    evidence: str
    importance: Literal["required", "preferred", "resume"]


@dataclass(frozen=True)
class Document:
    text: str
    skills: dict[str, Mention]
    headings: tuple[str, ...]


def plausible(alias: str, line: str, section: str, start: int) -> bool:
    lower = alias.lower()
    if lower not in {"c", "r", "go", "ai", "ml", "ts", "js", "rag", "iac"}:
        return True
    before = line[max(0, start - 90) : start]
    nearby = before + line[start : start + 90]
    context = (
        section == "Skills" or TECH_CONTEXT.search(nearby) or len(list(SKILLS.finditer(nearby))) > 1
    )
    if lower in {"c", "r", "go"}:
        if lower == "go" and alias != "Go" and alias != "GO" and section != "Skills":
            return False
        if (
            lower == "go"
            and not re.search(r"(?i)\b(?:with|using|in|learned|including)\s+$", before)
            and re.match(
                r"\s+(?:to|on|with|into|live|beyond|the|through|above|from|out|for|ahead|further)\b",
                line[start + 2 : start + 36],
                re.I,
            )
        ):
            return False
        if lower in {"c", "r"} and re.search(
            r"(?i)\b(grade|vitamin|hepatitis|option|level|class|section|category|drive|plan|series)\s*$",
            before,
        ):
            return False
        return bool(context or line.strip() == alias or re.search(r"[,/|]", nearby))
    if lower in {"ai", "ml", "ts", "js", "rag", "iac"}:
        if lower == "ml" and re.search(r"\d\s*$", before):
            return False
        return bool(alias.isupper() or section == "Skills" or context)
    return True


def clip(line: str, start: int, end: int, limit: int = 155):
    left = max(0, start - (limit - (end - start)) // 2)
    left = min(left, max(0, len(line) - limit))
    return (
        ("…" if left else "")
        + line[left : left + limit].strip()
        + ("…" if left + limit < len(line) else "")
    )


def priority(clause: str, start: int, end: int, default: str) -> str:
    # Prefer a direct suffix ("SQL preferred") over a heading on the same line.
    suffix = clause[end : end + 140].lstrip(" (:-")
    tail = re.sub(
        r"^(?:(?:is|are|would be|would be considered|experience|skills?)\s+)+",
        "",
        suffix,
        flags=re.I,
    )
    if PREFERRED.match(tail):
        return "preferred"
    if REQUIRED.match(tail):
        return "required"
    before = clause[max(0, start - 160) : start]
    cues = list(PRIORITY_CUE.finditer(before))
    if cues:
        return "preferred" if cues[-1]["preferred"] else "required"
    if (
        PREFERRED.search(suffix)
        and not REQUIRED.search(suffix)
        and not re.search(r",\s*(?:\w+\s+)?(?:is\s+)?preferred\b", suffix, re.I)
    ):
        return "preferred"
    return default


def analyze_text(raw: str, job: bool = False) -> Document:
    text = without_contacts(normalize(raw))
    found: dict[str, Mention] = {}
    seen_sections, clean = [], []
    default = "required"
    for i, (section, line) in enumerate(sections(text, job=job)):
        if (
            i == 0
            and not job
            and PERSON_NAME.fullmatch(line)
            and not (SKILLS.search(line) or ROLE_WORD.search(line))
        ):
            continue
        if section not in seen_sections:
            seen_sections.append(section)
        if job and (header := DIRECTIVE.match(line)):
            default = "preferred" if PREFERRED.search(header.group()) else "required"
        if not job and NEGATED.search(line):
            line = RESUME_AFFIRMATIVE.sub("; ", line)
        for clause in BREAK.split(line):
            if not clause.strip():
                continue
            if not job and NEGATED.search(clause):
                # Remove the negated tail from all three signals, including embeddings.
                clause = NEGATED.split(clause, maxsplit=1)[0]
            if not clause.strip():
                continue
            clean.append(clause.strip())
            for match in SKILLS.finditer(clause):
                alias = match.group()
                if not plausible(alias, clause, section, match.start()):
                    continue
                name = ALIASES[alias.casefold()]
                previous = found.get(name)
                if previous and job and previous.importance == "required":
                    continue
                importance = (
                    priority(clause, match.start(), match.end(), default) if job else "resume"
                )
                if previous:
                    if job and importance != "required":
                        continue
                    if not job and (
                        previous.section in {"Experience", "Projects"}
                        or section not in {"Experience", "Projects"}
                    ):
                        continue
                found[name] = Mention(
                    name=name,
                    category=CATEGORIES[name],
                    section=section,
                    evidence=clip(clause, *match.span()),
                    importance=importance,
                )
    return Document("\n".join(dict.fromkeys(clean)), found, tuple(seen_sections))
