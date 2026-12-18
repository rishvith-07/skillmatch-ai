"""Concrete, skill-specific practice prompts and honest editing advice."""

from app.nlp.skills import Document, Mention
from pydantic import BaseModel

PROJECTS = {
    "Data pipelines": "Ingest a daily public weather file, validate its schema and store the clean rows. Demonstrate a safe retry on a duplicate day.",
    "Spark": "Aggregate an open trip dataset with local PySpark. Compare partition counts and check the totals against a small hand-worked sample.",
    "Airflow": "Schedule a local workflow for extraction, validation and loading. Make a task fail, rerun it and document the recovery.",
    "Kafka": "Stream fictional order events between a producer and consumer. Show how duplicate events are detected.",
    "Redis": "Cache a frequently read API response. Measure cache hits and confirm that updates invalidate stale entries.",
    "Node.js": "Write a small HTTP service that reads a stream of events. Add request limits and automated tests for invalid input.",
    "Jest": "Test a shopping cart reducer. Cover a duplicate product, an empty basket and a bad quantity.",
    "FastAPI": "Create a typed catalog endpoint with pagination and error responses. Write an integration test and review the OpenAPI schema.",
    "Docker": "Package a small API with a health check and a reproducible container build. Document its image size and startup time.",
    "Kubernetes": "Deploy a toy service on a local cluster. Add readiness checks, roll out a change and record a rollback.",
    "AWS": "Use a local AWS emulator to process a sample file from a storage bucket. Test failures and document access rules.",
    "CI/CD": "Automate lint, tests and a preview build for a practice repository. Make a failing test block the build.",
    "GraphQL": "Expose a reading list with queries and mutations. Write a test for pagination and one for a missing record.",
    "Cypress": "Automate a sign-in flow and error recovery in a local practice app. Capture test runs and document a regression.",
    "TypeScript": "Convert a form to typed inputs and discriminated error states. Add tests for invalid data.",
    "React": "Build a filterable catalog with keyboard controls, saved filters and tests for the empty state.",
    "Next.js": "Build a small publication with dynamic article routes, metadata and a loading state. Measure page weight.",
    "SQL": "Analyze a public sales dataset using joins and window functions. Check totals against the source and explain one query plan.",
    "Python": "Write a command-line tool that validates a CSV, summarizes it and handles missing columns. Test it on malformed rows.",
    "PostgreSQL": "Design an order database, add constraints and compare a query plan before and after adding an index.",
    "Git": "Publish a practice repository with feature branches, a reviewed change and a tagged release. Explain one conflict resolution.",
    "REST APIs": "Build a paginated task service with validation, documented errors and integration tests.",
    "Figma": "Design a responsive checkout in components. Prototype a keyboard-friendly error flow and note the design decisions.",
    "Accessibility": "Audit a form using only a keyboard. Add focus indicators and labelled errors, then repeat the check.",
    "Excel": "Build a reproducible workbook with validated inputs and a pivot table. Reconcile a total with the source CSV.",
    "Machine learning": "Compare a classifier with a simple baseline on public data. Keep a test split and explain three mistakes.",
}
CATEGORY_PROJECT = {
    "Frontend": "Build a responsive dashboard with {name}. Include an empty state, keyboard navigation and a component test.",
    "Backend": "Use {name} in a small inventory service. Implement one read and one update, then test validation and failure cases.",
    "Mobile": "Build an offline reading list with {name}. Verify persistence, sync conflicts and an empty state on an emulator.",
    "Languages": "Write a log summarizer in {name}. Test invalid entries and benchmark it against a large fictional log.",
    "Data": "Use {name} in a public transit analysis. Reconcile the cleaned row count and explain one trend in a chart.",
    "AI & ML": "Use {name} on public support-ticket examples. Document a baseline, a held-out test and three error cases.",
    "Cloud & DevOps": "Use {name} in a local service lab. Document setup, one failure scenario and how to recover.",
    "Engineering": "Apply {name} to a small open-source practice app. Document a change, its tests and the result.",
}


COACHING = {
    "Languages": "Explain one choice in your code, such as the data structure you used, and how you checked the result.",
    "Frontend": "Show how a user interacts with your implementation. Include a screenshot and a reproducible UI test.",
    "Backend": "Describe the contract your service exposes and one edge case it handles. Link to the implementation if it is public.",
    "Mobile": "Explain which device or emulator you used and how you checked the behavior when connectivity changes.",
    "Data": "Show where the data came from, how you transformed it and how you verified the output.",
    "AI & ML": "Document the input, a simple baseline and an error case. Only cite measurements from a held-out set.",
    "Cloud & DevOps": "Record the setup and recovery steps. Separate local practice from any production responsibilities you have held.",
    "Engineering": "Give a concrete example of a change you made and the check you ran to verify it.",
}


class Advice(BaseModel):
    title: str
    text: str
    skill: str | None = None
    priority: str
    project: str | None = None


def project(mention: Mention) -> str:
    return PROJECTS.get(mention.name, CATEGORY_PROJECT[mention.category].format(name=mention.name))


def recommend(resume: Document, job: Document) -> list[Advice]:
    advice = []
    missing = [m for key, m in job.skills.items() if key not in resume.skills]
    missing.sort(key=lambda m: m.importance != "required")
    for index, m in enumerate(missing[:5]):
        related = next(
            (name for name, item in resume.skills.items() if item.category == m.category), None
        )
        previous = next(
            (p.name for p in reversed(missing[:index]) if p.category == m.category), None
        )
        if index == 0 and related:
            guidance = f"Your resume mentions {related}. Extend a project using {related} to practise {m.name} and document what you changed."
        elif previous:
            guidance = f"Try combining {m.name} with {previous} in one project. Explain the role of each tool and the result."
        else:
            guidance = COACHING[m.category]
        advice.append(
            Advice(
                title=f"Build evidence for {m.name}",
                skill=m.name,
                priority=m.importance,
                text=guidance,
                project=project(m),
            )
        )
    listed = [
        m.name for m in resume.skills.values() if m.section == "Skills" and m.name in job.skills
    ]
    if listed:
        advice.append(
            Advice(
                title="Show where you applied a skill",
                priority="resume",
                text=f"{', '.join(listed[:3])} appeared in your skills list. Add a project or experience bullet describing your own contribution and a result you can verify.",
            )
        )
    if not {"Projects", "Experience"}.intersection(resume.headings):
        advice.append(
            Advice(
                title="Give your work a clear heading",
                priority="resume",
                text="Add a Projects or Experience section. For each example, state the problem, your actions and what changed.",
            )
        )
    if not job.skills:
        advice.append(
            Advice(
                title="Add the full requirements",
                priority="resume",
                text="No listed skills were recognized. Include the role’s requirements and responsibilities to improve coverage.",
            )
        )
    if not advice or not missing:
        advice.append(
            Advice(
                title="Lead with relevant outcomes",
                priority="resume",
                text="Put your most relevant project first. Link to a demo or test result you can share and explain decisions you made. Skill mentions alone cannot show proficiency.",
            )
        )
    return advice
