from app.nlp.skills import CATEGORIES, analyze_text


def test_technical_terms():
    words = [
        "C++",
        "C#",
        ".NET",
        "Node.js",
        "Next.js",
        "CI/CD",
        "scikit-learn",
        "PostgreSQL",
        "C",
        "Java",
    ]
    doc = analyze_text("TECHNICAL SKILLS\n" + " / ".join(words))
    assert list(doc.skills) == words
    assert all(mention.section == "Skills" for mention in doc.skills.values())


def test_alias_resolution():
    doc = analyze_text(
        "Skills: ReactJS, JS, K8s, sklearn, Postgres, Amazon Web Services, GCP, cpp, C sharp"
    )
    assert list(doc.skills) == [
        "React",
        "JavaScript",
        "Kubernetes",
        "scikit-learn",
        "PostgreSQL",
        "AWS",
        "Google Cloud",
        "C++",
        "C#",
    ]
    assert len(CATEGORIES) >= 200


def test_boundaries():
    doc = analyze_text(
        "I go to the store with vitamin C, 20 mL milk & a grade R. JavaScript and MySQL. React Native."
    )
    assert set(doc.skills) == {"JavaScript", "MySQL", "React Native"}
    assert "Machine learning" in analyze_text("Built ML pipelines").skills
    assert "Go" in analyze_text("Experience with Go and Docker").skills


def test_job_priorities():
    doc = analyze_text(
        "Requirements:\nPython, SQL and Git\nNice to have:\nK8s, Docker and AWS\nRequired: AWS",
        job=True,
    )
    assert {k for k, v in doc.skills.items() if v.importance == "required"} == {
        "Python",
        "SQL",
        "Git",
        "AWS",
    }
    assert {k for k, v in doc.skills.items() if v.importance == "preferred"} == {
        "Docker",
        "Kubernetes",
    }
    mixed = analyze_text("Python required, React is a plus. Go preferred", job=True)
    assert [v.importance for v in mixed.skills.values()] == ["required", "preferred", "preferred"]


def test_evidence_and_privacy():
    doc = analyze_text(
        "Maya Chen\nEmail: maya@example.com\nSkills: Python, SQL\nProjects\nBuilt Python API with Flask. No experience with Go or Kubernetes, but used Docker."
    )
    assert set(doc.skills) == {"Python", "SQL", "Flask", "Docker"}
    assert doc.skills["Python"].section == "Projects"
    assert doc.skills["Python"].evidence == "Built Python API with Flask"
    assert "Maya" not in doc.text and "@" not in doc.text and "Kubernetes" not in doc.text


def test_mention_endpoint(signed):
    response = signed.post(
        "/api/skills", json={"text": "Preferred skills: Docker and Sqlite3", "job": True}
    )
    assert response.status_code == 200
    assert [(item["name"], item["importance"]) for item in response.json()] == [
        ("Docker", "preferred"),
        ("SQLite", "preferred"),
    ]


def test_repetition_is_not_extra_evidence():
    assert len(analyze_text("Skills: Python " * 500).skills) == 1
