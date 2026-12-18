"""Plain text normalization and conservative removal of common contact fields."""

import re
import unicodedata

CONTACT = re.compile(
    r"(?i)\b[\w.+-]+@[\w.-]+\.\w+\b|(?:https?://|www\.|linkedin\.com/|github\.com/)\S+|(?<!\w)\+?\d[\d .()\-]{7,}\d(?!\w)"
)
PERSONAL = re.compile(
    r"^(?:name|address|age|phone|email|mobile|gender|sex|marital status|date of birth|dob|race|nationality|religion|pronouns|disability|ethnicity)\s*[:\-]",
    re.I,
)
HEADINGS = {
    "Experience": (
        "experience",
        "work experience",
        "employment",
        "professional experience",
        "work history",
        "internships",
        "employment history",
    ),
    "Skills": (
        "skills",
        "technical skills",
        "tools",
        "technologies",
        "core competencies",
        "technical expertise",
        "skills and tools",
        "programming languages",
    ),
    "Projects": (
        "projects",
        "personal projects",
        "selected projects",
        "project experience",
        "portfolio",
    ),
    "Education": ("education", "qualifications", "academic background", "academics"),
    "Certifications": ("certifications", "certificates", "training", "courses"),
    "Summary": ("summary", "profile", "professional summary", "about me", "objective"),
}
SECTION_MAP = {a.casefold(): name for name, aliases in HEADINGS.items() for a in aliases}
SECTION = re.compile(
    r"^\s*(" + "|".join(sorted(SECTION_MAP, key=len, reverse=True)) + r")\s*(?::|$|\s+[–—-]\s+)",
    re.I,
)


def normalize(text: str) -> str:
    text = unicodedata.normalize("NFKC", text).replace("\u00ad", "").replace("\u200b", "")
    text = re.sub(r"[\u2010\u2011\u2012\u2013\u2014]", "-", text)
    text = re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f]", " ", text)
    return "\n".join(
        part for line in text.splitlines() if (part := re.sub(r"\s+", " ", line).strip())
    )


def sections(text: str, *, job: bool = False):
    section = "Overview"
    for line in text.splitlines():
        # Hash signs can start a Markdown heading or end a skill such as C#.
        line = line.lstrip(" \t•-*#").rstrip(" \t•-*")
        if match := SECTION.match(line):
            section = SECTION_MAP[match.group(1).casefold()]
            # "Qualifications" resets job priority after a preferred section.
            if not (job and match.group(1).casefold() == "qualifications"):
                line = line[match.end() :].lstrip()
        if line:
            yield section, line


def without_contacts(text: str) -> str:
    return "\n".join(
        CONTACT.sub("", line).strip() for line in text.splitlines() if not PERSONAL.match(line)
    )
