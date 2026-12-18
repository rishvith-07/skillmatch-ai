"""Paginated A4 report generated directly from the owner's saved result."""

from datetime import UTC, datetime
from html import escape
from io import BytesIO
from pathlib import Path

import reportlab
from app.schemas import Saved
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import (
    KeepTogether,
    PageBreak,
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)

FONTS = Path(reportlab.__file__).parent / "fonts"
for key, file in (("Vera", "Vera.ttf"), ("VeraBold", "VeraBd.ttf")):
    pdfmetrics.registerFont(TTFont(key, str(FONTS / file)))

INK = "#151931"
MUTED = "#525B72"
VIOLET = "#593ADD"
PAPER = "#F5F4FD"
GREEN = "#05745D"
AMBER = "#985212"
LINE = colors.HexColor("#DFE2ED")
WIDTH = A4[0] - 84


def paragraph(text, size=9, *, bold=False, color=INK, align=0, leading=None):
    return Paragraph(
        escape(str(text), quote=False),
        ParagraphStyle(
            "report",
            fontName="VeraBold" if bold else "Vera",
            fontSize=size,
            leading=leading or size * 1.45,
            textColor=colors.HexColor(color),
            alignment=align,
            splitLongWords=True,
        ),
    )


def head_foot(canvas, doc):
    canvas.saveState()
    h = A4[1]
    canvas.setFillColor(colors.HexColor(VIOLET))
    canvas.roundRect(42, h - 51, 21, 21, 6, fill=1, stroke=0)
    canvas.setLineWidth(2)
    canvas.setStrokeColor(colors.white)
    canvas.line(47, h - 41, 51, h - 45)
    canvas.line(51, h - 45, 58, h - 36)
    canvas.setFont("VeraBold", 13)
    canvas.setFillColor(colors.HexColor(INK))
    canvas.drawString(70, h - 45, "SkillMatch AI")
    canvas.setFont("Vera", 8.5)
    canvas.setFillColor(colors.HexColor(MUTED))
    canvas.drawRightString(A4[0] - 42, h - 44, "RESUME ANALYSIS     /     PERSONAL REPORT")
    canvas.setStrokeColor(LINE)
    canvas.setLineWidth(0.65)
    canvas.line(42, h - 65, A4[0] - 42, h - 65)
    canvas.line(42, 53, A4[0] - 42, 53)
    canvas.setFont("Vera", 8)
    canvas.drawString(
        42, 35, "Estimated compatibility only. Hiring decisions and employer ATS scores may differ."
    )
    canvas.drawRightString(A4[0] - 42, 35, f"{doc.page:02}")
    canvas.restoreState()


def section(title):
    return [Spacer(1, 20), paragraph(title, 13, bold=True), Spacer(1, 8)]


def table(rows, widths):
    cells = [[paragraph(s, 8, bold=True, color=MUTED) for s in rows[0]], *rows[1:]]
    grid = Table(cells, colWidths=widths, repeatRows=1, splitByRow=1, hAlign="LEFT")
    grid.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor(PAPER)),
                ("LINEBELOW", (0, 0), (-1, -1), 0.5, LINE),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("LEFTPADDING", (0, 0), (-1, -1), 9),
                ("RIGHTPADDING", (0, 0), (-1, -1), 9),
                ("TOPPADDING", (0, 0), (-1, -1), 7),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 7),
            ]
        )
    )
    return grid


def render_pdf(result: Saved) -> bytes:
    stream = BytesIO()
    document = SimpleDocTemplate(
        stream,
        pagesize=A4,
        title="SkillMatch AI | Match analysis",
        author="SkillMatch AI",
        topMargin=75,
        leftMargin=36,
        rightMargin=36,
        bottomMargin=60,
    )
    date = datetime.fromtimestamp(result.created_at / 1000, tz=UTC).strftime("%d %b %Y")
    matched = [s for s in result.skills if s.matched]
    gaps = sorted(
        (s for s in result.skills if not s.matched), key=lambda s: s.importance != "required"
    )
    story = [
        paragraph(result.role, 21, bold=True),
        Spacer(1, 4),
        paragraph("   /   ".join(filter(None, [result.company, date])), 10, color=MUTED),
        Spacer(1, 17),
    ]
    intro = Table(
        [
            [
                [
                    paragraph("ESTIMATED MATCH", 8, bold=True, color="#DFD9FF"),
                    Spacer(1, 3),
                    paragraph(f"{result.score:g}%", 26, bold=True, color="#FFFFFF"),
                ],
                [
                    paragraph(result.interpretation, 14, bold=True, color="#FFFFFF"),
                    Spacer(1, 5),
                    paragraph(
                        f"{len(matched)} skills matched    /    {len(gaps)} gaps    /    {sum(s.importance == 'required' for s in gaps)} required gaps",
                        9,
                        color="#EDEAFF",
                    ),
                ],
            ]
        ],
        colWidths=[165, WIDTH - 165],
        hAlign="LEFT",
    )
    intro.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), colors.HexColor(VIOLET)),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("LEFTPADDING", (0, 0), (-1, -1), 18),
                ("TOPPADDING", (0, 0), (-1, -1), 14),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 14),
            ]
        )
    )
    story.extend([intro, *section("How the score adds up")])
    rows = [["Signal", "Score", "Weight", "Contribution"]]
    for name, label in (
        ("required", "Required skill coverage"),
        ("preferred", "Preferred skill coverage"),
        ("keyword", "All listed skills"),
        ("tfidf", "TF-IDF similarity"),
        ("semantic", "Semantic similarity"),
    ):
        component = result.components[name]
        rows.append(
            [
                paragraph(label, 9, bold=True),
                paragraph("N/A" if component.score is None else f"{component.score:.1f}%"),
                paragraph(f"{component.weight:.1%}"),
                paragraph(f"{component.points:.2f} pts", color=VIOLET, bold=True),
            ]
        )
    story.extend(
        [
            table(rows, [WIDTH - 258, 75, 75, 108]),
            Spacer(1, 8),
            paragraph(
                "Each contribution equals the signal score multiplied by its weight. Missing signals are excluded and available weights are rescaled. Values are rounded.",
                8.5,
                color=MUTED,
            ),
        ]
    )
    for warning in result.warnings:
        story.extend([Spacer(1, 4), paragraph(warning, 8.5, color=AMBER)])
    if matched:
        names = [s.name for s in matched]
        story.extend(
            [
                *section("Matched skills"),
                paragraph(
                    ", ".join(names[:14])
                    + (f" and {len(names) - 14} more" if len(names) > 14 else ""),
                    10,
                    color=GREEN,
                ),
            ]
        )
    story.extend(section("Skills to prioritize" if gaps else "Next step"))
    if gaps:
        for kind in ("required", "preferred"):
            names = [s.name for s in gaps if s.importance == kind]
            if names:
                label = ", ".join(names[:10]) + (
                    f" and {len(names) - 10} more" if len(names) > 10 else ""
                )
                story.extend(
                    [
                        paragraph(kind.capitalize(), 9, bold=True, color=AMBER),
                        Spacer(1, 2),
                        paragraph(label, 10),
                        Spacer(1, 6),
                    ]
                )
    else:
        story.append(paragraph(result.recommendations[0].text, 10))
    story.extend(
        [
            Spacer(1, 7),
            paragraph(
                "A mention does not establish proficiency. Review each gap against the posting and your actual experience.",
                9,
                color=MUTED,
            ),
            PageBreak(),
            paragraph("Your action plan", 20, bold=True),
            Spacer(1, 4),
            paragraph(
                "Prioritize requirements first. Add a skill only when you can demonstrate it.",
                10,
                color=MUTED,
            ),
        ]
    )
    for index, advice in enumerate(result.recommendations, 1):
        block = [
            Spacer(1, 14),
            paragraph(f"{index:02}   /   {advice.priority.upper()}", 8, bold=True, color=VIOLET),
            Spacer(1, 3),
            paragraph(advice.title, 11, bold=True),
            Spacer(1, 4),
            paragraph(advice.text, 9.2),
        ]
        if advice.project:
            block.extend(
                [Spacer(1, 4), paragraph("Practice project — " + advice.project, 9.2, color=MUTED)]
            )
        story.append(KeepTogether(block))
    if result.skills:
        evidence = [["Skill", "Priority", "Evidence or gap"]]
        for item in [*gaps, *matched]:
            status = item.section if item.matched else "Missing"
            quote = item.evidence if item.matched else item.job_evidence
            detail = [paragraph(status, 8, bold=True, color=GREEN if item.matched else AMBER)]
            if quote:
                detail.extend([Spacer(1, 2), paragraph(quote, 8.2, color=MUTED)])
            evidence.append(
                [
                    paragraph(item.name, 8.5, bold=True),
                    paragraph(item.importance.capitalize(), 8.5),
                    detail,
                ]
            )
        # Keep the caption with the table while allowing evidence to paginate.
        caption = paragraph("Skill evidence", 13, bold=True)
        caption.keepWithNext = True
        explanation = paragraph(
            "Matched rows cite the resume. Missing rows cite the job when excerpts are saved.",
            9,
            color=MUTED,
        )
        explanation.keepWithNext = True
        explanation.style.spaceAfter = 10
        caption.style.spaceAfter = 4
        story.extend([Spacer(1, 17), caption, explanation, table(evidence, [120, 85, WIDTH - 205])])
    document.build(story, onFirstPage=head_foot, onLaterPages=head_foot)
    return stream.getvalue()
