import {
  ArrowRight,
  ChevronDown,
  FileText,
  Layers,
  LockKeyhole,
  ScanText,
  Scale,
  TriangleAlert,
} from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { PublicFooter, PublicNav } from '../components/PublicNav'
import { BenchmarkPanel } from '../components/BenchmarkPanel'
import { Alert, Loader, RoleSelect } from '../components/Common'
import { methodInfo, methods, signalInfo, signals } from '../services/methods'
import { percent, useDemo, useSession } from '../services/api'
import '../styles/method.css'

const colors = ['var(--chart)', 'var(--chart-2)', 'var(--chart-3)', 'var(--violet)', 'var(--cyan)']

function WorkedExample() {
  const [index, choose] = useState(0)
  const { data, error, refetch } = useDemo()
  if (error) return <Alert error={error} retry={() => void refetch()} />
  if (!data) return <Loader compact text="Calculating the example…" />
  const { result } = data.examples[index]
  return (
    <div className="worked-example">
      <div className="between">
        <strong>Fictional example</strong>
        <RoleSelect
          label="Example role"
          value={String(index)}
          onChange={(v) => choose(Number(v))}
          options={data.examples.map((item, i) => ({ value: String(i), label: item.job.role }))}
        />
      </div>
      <div className="contributions" aria-hidden="true">
        {signals.map((signal, i) => (
          <span
            key={signal}
            style={{ background: colors[i], width: percent(result.components[signal].points, 3) }}
          />
        ))}
      </div>
      <ul>
        {signals.map((signal, i) => {
          const component = result.components[signal]
          return (
            <li key={signal}>
              <span>
                <i style={{ background: colors[i] }} />
                {signalInfo[signal].label}
              </span>
              <strong>{component.score == null ? 'N/A' : component.points.toFixed(1) + ' pts'}</strong>
            </li>
          )
        })}
      </ul>
      <div className="between worked-total" aria-live="polite">
        Hybrid estimate <b>{percent(result.score, 1)}</b>
      </div>
      <small>Point values are rounded for display.</small>
    </div>
  )
}

export default function Methodology() {
  const session = useSession()
  return (
    <div className="marketing">
      <PublicNav />
      <main id="content" className="method-page public-width">
        <div className="method-intro">
          <span className="eyebrow">
            <Scale size={16} /> Methodology
          </span>
          <h1>
            What goes into <span>a match?</span>
          </h1>
          <p>
            SkillMatch estimates how closely your resume aligns with one job description. You can trace
            every point to the signals below.
          </p>
        </div>
        <section className="method-flow">
          <div>
            <FileText />
            <h2>Read the text</h2>
            <p>
              Extract text from a PDF, DOCX or TXT file. Normalize spacing and Unicode, keep terms like
              C++ intact and identify sections such as Experience and Projects.
            </p>
          </div>
          <div>
            <ScanText />
            <h2>Find the evidence</h2>
            <p>
              Identify skills using a technical vocabulary, aliases and word boundaries. Use job headings
              and cues to separate required and preferred mentions.
            </p>
          </div>
          <div>
            <Layers />
            <h2>Compare the signals</h2>
            <p>
              Combine coverage, shared terms and semantic similarity. Each result shows both matched
              phrases and gaps to check against the job.
            </p>
          </div>
        </section>
        <section className="weights panel" id="weights">
          <div>
            <span className="eyebrow">Scoring model</span>
            <h2>How we weight the score</h2>
            <p>
              Multiply each percentage by its weight and add the contributions. The five weights are
              human-chosen heuristics. Skill coverage carries the most influence.
            </p>
            <p>
              {signals.map((k) => signalInfo[k].label + ' ' + percent(signalInfo[k].weight)).join(' · ')}
            </p>
            <p>
              If your resume shows 4 of 5 required skills, that’s 80% coverage. When all signals are
              available, this adds 36 points.
            </p>
            <p>
              Unavailable signals drop out. The remaining weights are scaled to total 100%. This includes
              cases where MiniLM is offline or no preferred skills are listed.
            </p>
          </div>
          <WorkedExample />
        </section>
        <section id="models" className="method-explain">
          <h2>Four ways to compare text</h2>
          {methods.map((m) => (
            <details key={m}>
              <summary className="between">
                {methodInfo[m].name}
                <ChevronDown size={18} />
              </summary>
              <p>
                {methodInfo[m].description} {methodInfo[m].limit}
              </p>
              {m === 'tfidf' && (
                <p>
                  Term frequency rewards recurring terms on a log scale. Inverse document frequency
                  discounts common ones using 176 occupation profiles adapted from the{' '}
                  <a href="https://www.onetcenter.org/database.html" className="link">
                    O*NET® 31.1 Database
                  </a>{' '}
                  by USDOL/ETA under{' '}
                  <a href="https://creativecommons.org/licenses/by/4.0/" className="link">
                    CC BY 4.0
                  </a>
                  , plus the skill vocabulary. Cosine similarity divides a dot product by the product of
                  the two vector lengths, measuring direction instead of text length.
                </p>
              )}
              {m === 'semantic' && (
                <p>
                  A local, quantized all-MiniLM-L6-v2 model processes overlapping passages of up to 224
                  tokens. We average token vectors, ignoring padding, and normalize them. For each job
                  passage we take the best cosine match in the resume, average those values and clip to
                  0–1. For very long inputs we sample up to 64 passages across the document.
                </p>
              )}
              {m === 'hybrid' && (
                <p>
                  An exact keyword match measures all detected skills. It overlaps with required and
                  preferred coverage intentionally. The interpretation bands are limited below 45%,
                  partial from 45% and strong from 75%.
                </p>
              )}
            </details>
          ))}
        </section>
        <BenchmarkPanel />
        <section id="privacy" className="method-notes">
          <div>
            <TriangleAlert />
            <h2>Read estimates critically</h2>
            <p>
              This is personal guidance. It cannot reproduce an employer’s ATS, predict a hiring decision
              or establish proficiency. Lists of keywords can inflate coverage. The English-language
              parser can miss unusual wording, abbreviations, scans or negations. Verify the excerpts and
              add only truthful evidence.
            </p>
          </div>
          <div>
            <LockKeyhole />
            <h2>Privacy and retention</h2>
            <p>
              Processing runs on the app server. Original documents are discarded after parsing. Contact
              patterns are removed where recognized, but excerpts may still contain personal details.
            </p>
            <p>
              Guest reports stay in this tab until you refresh, leave the site, clear the session or
              reach one hour. Signing in saves a selected report only after you confirm.
            </p>
            <p>
              Accounts keep scores, labels, skills, recommendations and optional excerpts. You can turn
              off future excerpts or delete saved reports in Settings.
            </p>
          </div>
        </section>
        <Link className="btn primary large" to={session.data ? '/analyze' : '/guest/analyze'}>
          Analyze my resume <ArrowRight size={17} />
        </Link>
      </main>
      <PublicFooter />
    </div>
  )
}
