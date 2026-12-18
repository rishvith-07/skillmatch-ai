import io
from zipfile import ZipFile

import pytest
from app.nlp.text import normalize
from app.parsers.documents import MAX_RESUME, DocumentError, parse
from reportlab.pdfgen.canvas import Canvas


def make_pdf(content):
    stream = io.BytesIO()
    canvas = Canvas(stream)
    if content:
        canvas.drawString(50, 600, content)
    canvas.showPage()
    canvas.save()
    return stream.getvalue()


def make_docx():
    stream = io.BytesIO()
    with ZipFile(stream, "w") as doc:
        doc.writestr("[Content_Types].xml", "<Types/>")
        doc.writestr(
            "word/document.xml",
            '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Skills</w:t></w:r></w:p><w:p><w:r><w:t>Postgre</w:t></w:r><w:r><w:t>SQL and Python</w:t></w:r></w:p></w:body></w:document>',
        )
    return stream.getvalue()


@pytest.mark.parametrize(
    "file,data,expected",
    [
        ("cv.PDF", make_pdf("React and Flask"), "React and Flask"),
        ("cv.docx", make_docx(), "Skills\nPostgreSQL and Python"),
        ("resume.txt", "  Résumé\r\n C++  C#  ".encode("utf-16"), "Résumé\nC++ C#"),
    ],
)
def test_parsers_and_upload(signed, file, data, expected):
    assert parse(file, data) == expected
    response = signed.post("/api/parse", files={"file": (file, data)})
    assert response.status_code == 200, response.text
    assert response.json()["text"] == expected
    assert response.json()["characters"] == len(expected)


@pytest.mark.parametrize(
    "name,data,expected",
    [
        ("demo.pdf", make_pdf("Built an accessible design system"), "accessible"),
        ("demo.docx", make_docx(), "PostgreSQL"),
        ("demo.txt", b"Designed and tested data pipelines", "pipelines"),
    ],
)
def test_guest_parser_without_session(client, name, data, expected):
    response = client.post("/api/guest/parse", files={"file": (name, data)})
    assert response.status_code == 200 and expected in response.json()["text"]
    assert client.get("/api/auth/session").json() is None


def test_scanned_pdf_help():
    with pytest.raises(DocumentError, match="OCR"):
        parse("resume.pdf", make_pdf(""))


@pytest.mark.parametrize(
    "name,data",
    [
        ("cv.txt", b"\x00xx"),
        ("cv.txt", b"  "),
        ("a.docx", b"x"),
        ("a.pdf", b"not pdf"),
        ("cv.rtf", b"content"),
        ("long.txt", b"a" * (MAX_RESUME + 1)),
        ("cv.txt", b"%PDF-1.4"),
    ],
)
def test_reject_invalid(name, data):
    with pytest.raises(DocumentError):
        parse(name, data)


def test_upload_errors(client, signed):
    assert signed.post("/api/parse", files={"file": ("cv.pdf", b"text")}).status_code == 422
    assert (
        signed.post(
            "/api/parse", files={"file": ("x.txt", b"a" * (5 * 1024 * 1024 + 1))}
        ).status_code
        == 413
    )
    signed.post("/api/auth/logout")
    assert client.post("/api/parse", files={"file": ("cv.txt", b"data")}).status_code == 401


def test_unicode():
    assert (
        normalize(" \u200bSkills:\r\n\tＣ＋＋  CI/CD  scikit‑learn\u00ad ")
        == "Skills:\nC++ CI/CD scikit-learn"
    )
