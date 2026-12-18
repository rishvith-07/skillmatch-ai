import { useState } from 'react'
import {
  ArrowRight,
  ChartNoAxesColumn,
  ChevronDown,
  FileUp,
  LockKeyhole,
  Play,
  ScanText,
  ShieldCheck,
  Sparkles,
  Waypoints,
  ListChecks,
  Fingerprint,
  Layers3,
} from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import { PublicFooter, PublicNav } from '../components/PublicNav'
import { Preview } from '../components/Preview'
import { Benefits } from '../components/Benefits'
import { GoogleButton } from '../components/GoogleButton'
import { Waves } from '../components/Waves'
import { Tag } from '../components/Common'
import { useFinishAuth } from '../services/finishAuth'
import { percent, useDemo, useSession } from '../services/api'
import { signals, signalInfo } from '../services/methods'
import * as motion from 'motion/react-m'
import { useReducedMotion } from 'motion/react'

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
    'Yes. Use your own resume as a guest, or explore three fictional roles in the demo. Guest results clear when you refresh or after an hour. Sign in only if you want to save a result.',
  ],
  [
    'Which file types can I upload?',
    'Use a text-based PDF up to 25 pages, a DOCX or a TXT file up to 5 MB. The resume limit is 40,000 characters. For scans, use an OCR tool first or paste the text.',
  ],
  [
    'What happens to my resume?',
    'Your file is processed on the application server and discarded. If signed in, your account stores the derived results and short supporting excerpts. You can disable excerpts for future analyses and delete saved reports in Settings.',
  ],
  [
    'Can I compare more than one job?',
    'Yes. Compare up to three jobs as a guest or ten with a free account with the same resume. Review the ranking and open each role’s full score, gaps and recommendations.',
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
          {chosen.importance} · Practice project
        </span>
        <p>{chosen.project}</p>
      </div>
    </div>
  )
}

function SignalExplorer({ index }: { index: number }) {
  const demo = useDemo()
  const [selected, choose] = useState(0)
  const signal = signals[selected]
  const component = demo.data?.examples[index]?.result.components[signal]
  return (
    <div className="engine-display">
      <div className="engine-tabs">
        {signals.map((name, i) => (
          <button key={name} type="button" aria-pressed={selected === i} onClick={() => choose(i)}>
            <span>{signalInfo[name].label}</span>
            <b>{percent(demo.data?.examples[index]?.result.components[name].score, 1)}</b>
          </button>
        ))}
      </div>
      <div className="engine-info" aria-live="polite">
        <Layers3 size={24} />
        <h3>{signalInfo[signal].label}</h3>
        <p>
          {component?.score == null
            ? 'Unavailable in this example. Its weight is shared among the available signals.'
            : signalInfo[signal].description}
        </p>
        {component && (
          <div>
            <b>{Number(component.points.toFixed(1))}</b> points toward the score
          </div>
        )}
      </div>
    </div>
  )
}
export default function Landing() {
  const { data: user } = useSession()
  const { data: demo } = useDemo()
  const [index, select] = useState(0)
  const [search] = useSearchParams()
  const [open, show] = useState(search.get('demo') === '1')
  const [view, setView] = useState<'gaps' | 'compare'>('gaps')
  const finish = useFinishAuth()
  const reduced = useReducedMotion()
  const destination = user ? '/analyze' : '/guest/analyze'
  const ranked = demo?.examples
    .map((row, id) => ({ ...row, id }))
    .sort((a, b) => b.result.score - a.result.score)
  const role = demo?.examples[index]?.job.role
  return (
    <div className="marketing">
      <PublicNav />
      <main id="content">
        <section id="product" className="hero">
          <Waves />
          <div className="public-width hero-grid">
            <div className="hero-copy">
              <div className="kicker">
                <span className="signal-glyph" aria-hidden>
                  <i />
                  <i />
                  <i />
                  <i />
                  <i />
                </span>
                AI resume matching
              </div>
              <h1>
                See how your <br />
                resume fits <br />
                <em>the role.</em>
              </h1>
              <p>
                Compare your resume with any job description. Find your strongest matches, uncover
                missing skills and see the evidence behind your score.
              </p>
              <div className="hero-actions">
                <Link className="btn primary large" to={destination}>
                  {user ? 'Analyze resume' : 'Analyze Resume Free'} <ArrowRight size={18} />
                </Link>
                <button type="button" onClick={() => show(true)} className="btn secondary large">
                  <Play size={15} fill="currentColor" />
                  Explore Live Demo
                </button>
              </div>
              <div className="trust">
                <LockKeyhole size={15} />
                {user ? 'Signed in · Reports save to your history' : 'No account required'}
                <i /> PDF, DOCX or TXT
              </div>
              {!user && <GoogleButton onSuccess={finish} quiet />}
            </div>
            <div className="hero-report">
              <Preview index={index} onSelect={select} open={open} onOpenChange={show} />
            </div>
          </div>
        </section>
        <section id="how-it-works" className="public-width public-section workflow">
          <div>
            <div className="kicker">How it works</div>
            <h2>From job post to action plan.</h2>
          </div>
          <div className="steps">
            {steps.map(([Icon, title, body], i) => (
              <motion.div
                key={title}
                initial={reduced ? false : { y: 14 }}
                whileInView={{ y: 0 }}
                viewport={{ once: true, amount: 0.4 }}
                transition={{ delay: i * 0.08, duration: 0.4 }}
              >
                <div className="step-no">
                  <Icon size={22} />
                  <span>0{i + 1}</span>
                </div>
                <h3>{title}</h3>
                <p>{body}</p>
              </motion.div>
            ))}
          </div>
        </section>
        <section id="features" className="engine">
          <div className="public-width public-section">
            <div className="engine-title">
              <div>
                <div className="kicker">Matching engine</div>
                <h2>One score you can take apart.</h2>
              </div>
              <p>
                Explore each signal for the {role || 'sample'} role. The hybrid score combines skill
                coverage, wording and meaning.{' '}
                <Link className="link" to="/methodology">
                  Read the methodology <ArrowRight size={15} />
                </Link>
              </p>
            </div>
            <SignalExplorer index={index} />
          </div>
        </section>
        <section className="public-width public-section landing-split">
          <div>
            <div className="kicker">Plan your next move</div>
            <h2>What would make a difference?</h2>
            <div className="feature-picks">
              <button onClick={() => setView('gaps')} aria-pressed={view === 'gaps'}>
                <ListChecks />
                <span>
                  <strong>Build the missing skills</strong>Pick a gap to see a practical project you can
                  work on.
                </span>
              </button>
              <button onClick={() => setView('compare')} aria-pressed={view === 'compare'}>
                <Waypoints />
                <span>
                  <strong>Compare opportunities</strong>Rank roles against the same resume and inspect
                  each result.
                </span>
              </button>
            </div>
          </div>
          <div className="feature-stage">
            {view === 'gaps' ? (
              <SkillExample key={index} index={index} />
            ) : (
              <div className="panel sample-ranked">
                <h3>One resume, three roles</h3>
                <p>Maya Chen · Fictional demo</p>
                {ranked?.map((row) => (
                  <button
                    key={row.id}
                    onClick={() => {
                      select(row.id)
                      show(true)
                    }}
                  >
                    <span>{row.job.role}</span>
                    <b>{percent(row.result.score, 1)}</b>
                    <i>
                      <motion.span
                        initial={reduced ? false : { scaleX: 0 }}
                        whileInView={{ scaleX: row.result.score / 100 }}
                        viewport={{ once: true }}
                      />
                    </i>
                  </button>
                ))}
              </div>
            )}
          </div>
        </section>
        <section id="access" className="access-section">
          <div className="public-width public-section landing-split">
            <div>
              <div className="kicker">Guest vs Account</div>
              <h2>Start as a guest. Save when you’re ready.</h2>
              <p>
                Analyze your resume without creating an account. A free account lets you save results,
                track progress and compare more opportunities.
              </p>
              <div className="hero-actions">
                {user ? (
                  <Link to="/dashboard" className="btn primary">
                    Open dashboard
                  </Link>
                ) : (
                  <>
                    <Link to="/register" className="btn primary">
                      Create Free Account <ArrowRight size={16} />
                    </Link>
                    <Link to="/guest/analyze" className="btn secondary">
                      Continue as Guest
                    </Link>
                  </>
                )}
              </div>
              {!user && (
                <Link className="link access-login" to="/login">
                  Sign in <ArrowRight size={15} />
                </Link>
              )}
            </div>
            <Benefits />
          </div>
        </section>
        <section className="public-width assurance">
          <div>
            <Fingerprint />
            <h3>Your content stays private</h3>
            <p>
              Files are discarded after parsing. Guest results stay in this tab for up to one hour and
              clear on refresh.
            </p>
          </div>
          <div>
            <ShieldCheck />
            <h3>You decide what stays</h3>
            <p>
              Control saved excerpts or delete reports in Settings. Matching runs on the SkillMatch
              server.
            </p>
            <Link to="/methodology#privacy" className="link">
              Read about privacy <ArrowRight size={15} />
            </Link>
          </div>
        </section>
        <section id="faq" className="faq public-width public-section">
          <div>
            <div className="kicker">FAQ</div>
            <h2>Good to know.</h2>
          </div>
          <div>
            {faq.map(([question, answer]) => (
              <details key={question}>
                <summary>
                  {question}
                  <ChevronDown size={19} />
                </summary>
                <p>{answer}</p>
              </details>
            ))}
          </div>
        </section>
        <section className="end-cta">
          <div className="public-width">
            <h2>Bring a role you’re excited about.</h2>
            <Link to={destination} className="btn large">
              Analyze Resume Free <ArrowRight size={18} />
            </Link>
          </div>
        </section>
      </main>
      <PublicFooter />
    </div>
  )
}
