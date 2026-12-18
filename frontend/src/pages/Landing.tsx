import { useState } from 'react'
import {
  ArrowRight,
  ChartNoAxesColumn,
  ChevronDown,
  FileUp,
  Layers3,
  ListChecks,
  LockKeyhole,
  Play,
  ScanText,
  ShieldCheck,
  Sparkles,
  Split,
  Target,
  Waypoints,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { PublicFooter, PublicNav } from '../components/PublicNav'
import { Preview } from '../components/Preview'
import { Waves } from '../components/Waves'
import { Tag } from '../components/Common'
import { useDemo, useSession } from '../services/api'

const steps = [
  [
    FileUp,
    'Add your resume',
    'Upload a PDF, DOCX or TXT file, or paste the text. Review exactly what was extracted.',
  ],
  [
    ScanText,
    'Paste a job description',
    'Add a role you’re considering. SkillMatch separates required skills from preferred ones.',
  ],
  [
    ChartNoAxesColumn,
    'Explore your match',
    'See which skills overlap, review the evidence and choose a project to close a gap.',
  ],
] as const
const faq = [
  [
    'What does my match score mean?',
    'It estimates alignment between two texts. Skill coverage, TF-IDF and sentence embeddings contribute to the score. Employers use different systems and review processes. The estimate cannot predict interviews or hiring decisions.',
  ],
  [
    'Can I try SkillMatch without an account?',
    'Yes. Use the interactive demo to switch between three roles, inspect the fictional input texts and explore the results. Sign in to analyze your own documents and save your work.',
  ],
  [
    'Which file types can I upload?',
    'Use a text-based PDF up to 25 pages, a DOCX or a TXT file up to 5 MB. The resume limit is 40,000 characters. For scans, use an OCR tool first or paste the text.',
  ],
  [
    'What happens to my resume?',
    'Your file is processed on the application server and discarded. Your account stores the derived results and short supporting excerpts. You can disable excerpts for future analyses and delete saved reports in Settings.',
  ],
  [
    'Can I compare more than one job?',
    'Yes. Compare two to six job descriptions with the same resume. Review the ranking and open each role’s full score, gaps and recommendations.',
  ],
  [
    'Do I need an AI subscription?',
    'No. The matching engine runs on the application server. If the local embedding model is unavailable, the report identifies which other signals were used.',
  ],
]
function SkillExample({ index }: { index: number }) {
  const { data } = useDemo()
  const [selection, setSelection] = useState(0)
  const gaps = data?.examples[index].result.skills.filter((x) => !x.matched) ?? []
  const chosen = gaps[selection] ?? gaps[0]
  if (!chosen) return null
  return (
    <div className="skill-example panel">
      <div className="between">
        <h3>Skill gaps</h3>
        <span className="demo-label">
          <span />
          Demo
        </span>
      </div>
      <p>{data?.examples[index].job.role} · Select a skill</p>
      <div className="tag-list">
        {gaps.slice(0, 4).map((s, i) => (
          <button key={s.name} type="button" aria-pressed={chosen === s} onClick={() => setSelection(i)}>
            <Tag name={s.name} matched={false} />
          </button>
        ))}
      </div>
      <div className="project-box">
        <span>
          <Sparkles size={16} />
          {chosen.importance} · Project idea
        </span>
        <p>{chosen.project}</p>
      </div>
    </div>
  )
}
export default function Landing() {
  const { data: user } = useSession()
  const [index, select] = useState(0)
  const [open, show] = useState(false)
  const destination = user ? '/analyze' : '/register'
  return (
    <div className="marketing">
      <PublicNav />
      <main id="content">
        <section className="hero" id="product">
          <Waves />
          <div className="public-width hero-grid">
            <div className="hero-copy">
              <span className="eyebrow">
                <Sparkles size={15} fill="currentColor" /> AI-powered resume matching
              </span>
              <h1>
                Find your fit.
                <br />
                <span>Close the gaps.</span>
              </h1>
              <p>
                Compare your resume with any job description. See what matches, what’s missing, and where
                to improve.
              </p>
              <div className="hero-actions">
                <Link to={destination} className="btn primary large">
                  Analyze my resume <ArrowRight size={19} />
                </Link>
                <button type="button" className="btn secondary large" onClick={() => show(true)}>
                  <Play size={16} fill="currentColor" /> Try live demo
                </button>
              </div>
              <div className="trust">
                <LockKeyhole size={15} /> Private by design <span /> No credit card required
              </div>
            </div>
            <div className="hero-report">
              <Preview index={index} onSelect={select} open={open} onOpenChange={show} />
            </div>
          </div>
        </section>
        <section className="workflow public-width public-section" id="how-it-works">
          <div className="section-intro">
            <span>How it works</span>
            <h2>From resume to roadmap in three steps.</h2>
          </div>
          <ol>
            {steps.map(([Icon, title, description], i) => (
              <li key={title}>
                <div className="step-icon">
                  <Icon size={26} />
                  <span>0{i + 1}</span>
                </div>
                <h3>{title}</h3>
                <p>{description}</p>
              </li>
            ))}
          </ol>
        </section>
        <section id="features" className="features">
          <div className="public-width public-section">
            <div className="feature-focus">
              <div>
                <div className="section-intro">
                  <span>Features</span>
                  <h2>Know what to work on next.</h2>
                </div>
                <p>
                  Go beyond a single number. Check which requirements your resume supports and get
                  practice ideas for the skills you want to build.
                </p>
                <Link className="link" to={destination}>
                  Explore my skill gaps <ArrowRight size={16} />
                </Link>
              </div>
              <SkillExample key={index} index={index} />
            </div>
            <div className="feature-strip">
              <div>
                <Split />
                <h3>Compare opportunities</h3>
                <p>Rank up to six roles with the same resume and see what drives the differences.</p>
              </div>
              <div>
                <ListChecks />
                <h3>Trace the evidence</h3>
                <p>See the resume section and job requirement behind each recognized skill.</p>
              </div>
              <div>
                <Layers3 />
                <h3>Keep a record</h3>
                <p>Return to previous analyses or download a personal PDF with your next steps.</p>
              </div>
            </div>
          </div>
        </section>
        <section className="assurance public-width public-section">
          <div>
            <Waypoints />
            <h2>Every score explained.</h2>
            <p>
              Inspect the impact of skill coverage, text overlap and semantic similarity. Scores estimate
              compatibility and cannot predict hiring decisions.
            </p>
            <Link className="link" to="/methodology">
              Read our methodology <ArrowRight size={16} />
            </Link>
          </div>
          <div>
            <ShieldCheck />
            <h2>Your data stays yours.</h2>
            <p>
              Documents are processed on the app server without third-party AI calls. Uploaded files are
              discarded. You control saved evidence and can delete your results.
            </p>
          </div>
        </section>
        <section className="faq public-width public-section" id="faq">
          <div className="section-intro">
            <span>FAQ</span>
            <h2>Questions, answered.</h2>
          </div>
          <div>
            {faq.map(([q, a]) => (
              <details key={q}>
                <summary className="between">
                  {q}
                  <ChevronDown size={19} />
                </summary>
                <p>{a}</p>
              </details>
            ))}
          </div>
        </section>
        <section className="public-width">
          <div className="end-cta">
            <Waves />
            <Target size={32} />
            <h2>How well does your resume fit?</h2>
            <Link to={destination} className="btn primary large">
              Analyze my resume <ArrowRight size={18} />
            </Link>
          </div>
        </section>
      </main>
      <PublicFooter />
    </div>
  )
}
