import { useGuestRoute } from '../services/guest'
import { useState } from 'react'
import {
  ArrowRight,
  BookOpen,
  Check,
  ChevronDown,
  CircleAlert,
  ClipboardList,
  Lightbulb,
  ScanLine,
  Sparkles,
  X,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { percent } from '../services/api'
import { signalInfo, signals } from '../services/methods'
import type { Result, Saved, Skill } from '../types'
import { Meter, ScoreRing } from './Common'
import '../styles/results.css'

export function ResultHero({ result }: { result: Result }) {
  const [weights, showWeights] = useState(false)
  const gapCount = result.skills.filter((s) => !s.matched && s.importance === 'required').length
  const total = result.skills.length
  const count = result.skills.filter((s) => s.matched).length
  return (
    <section className="panel result-hero">
      <div className="result-summary">
        <ScoreRing score={result.score} label="Compatibility" diameter={198} />
        <div className="result-intro">
          <span className="micro-label">Estimated match</span>
          <h2>{result.interpretation}</h2>
          <p>
            {total ? (
              <>
                <strong>
                  {count} of {total}
                </strong>{' '}
                listed skills found in your resume.
              </>
            ) : (
              'This estimate uses text similarity only.'
            )}
          </p>
          {!!total && (
            <span className={'result-flag ' + (gapCount ? 'gap' : 'good')}>
              {gapCount ? <CircleAlert size={15} /> : <Check size={15} />}
              {gapCount
                ? gapCount + ' required ' + (gapCount === 1 ? 'gap' : 'gaps')
                : result.components.required.score === null
                  ? 'No required skills identified'
                  : 'All required skills matched'}
            </span>
          )}
        </div>
      </div>
      <div className="result-breakdown">
        <div className="between">
          <h2>Score breakdown</h2>
          <div className="switcher mini">
            <button type="button" aria-pressed={!weights} onClick={() => showWeights(false)}>
              Scores
            </button>
            <button type="button" aria-pressed={weights} onClick={() => showWeights(true)}>
              Weights
            </button>
          </div>
        </div>
        <div className="signal-bars">
          {signals.map((s) => (
            <Meter
              key={s}
              name={signalInfo[s].label}
              color={s === 'required' ? 'var(--chart-2)' : undefined}
              score={weights ? result.components[s].weight * 100 : result.components[s].score}
              extra={result.components[s].score === null ? 'N/A' : undefined}
            />
          ))}
        </div>
      </div>
    </section>
  )
}

export function Evidence({ skill }: { skill: Skill }) {
  const evidence = skill.matched ? skill.evidence : skill.job_evidence
  return (
    <div className="evidence">
      <span>
        <ScanLine size={15} />
        {skill.matched ? (skill.section ?? 'Resume') : 'Job description'} · {skill.importance}
      </span>
      <p>
        {evidence ? '“' + evidence + '”' : 'Text excerpts were disabled when this analysis was saved.'}
      </p>
      {!skill.matched && (
        <p>
          <strong>Practice idea</strong> {skill.project}
        </p>
      )}
    </div>
  )
}

export function SkillOverview({ item }: { item: Saved }) {
  const guest = useGuestRoute()
  const [selected, select] = useState<Skill | null>(null)
  return (
    <section className="panel padded skill-overview">
      <div className="between">
        <h2>Skills overview</h2>
        <Link className="link" to={(guest ? '/guest' : '') + '/skills?id=' + item.id}>
          Explore gaps <ArrowRight size={15} />
        </Link>
      </div>
      {item.skills.length ? (
        <>
          <p className="subtext">Select a skill to inspect the evidence.</p>
          {[true, false].map((matched) => {
            const skills = item.skills.filter((s) => s.matched === matched)
            return (
              <div key={String(matched)} className="skill-part">
                <h3>
                  {matched ? 'Matched' : 'Missing'} <span>{skills.length}</span>
                </h3>
                <div className="tag-list">
                  {skills.map((s) => (
                    <button
                      key={s.name}
                      type="button"
                      className={
                        'tag ' + (s.matched ? 'good' : s.importance === 'required' ? 'low' : 'gap')
                      }
                      aria-pressed={selected?.name === s.name}
                      onClick={() => select(selected?.name === s.name ? null : s)}
                    >
                      {s.matched ? <Check size={14} /> : <X size={14} />}
                      {s.name}
                    </button>
                  ))}
                  {!skills.length && (
                    <p className="subtext">
                      {matched ? 'No matches found.' : 'All recognized skills matched.'}
                    </p>
                  )}
                </div>
              </div>
            )
          })}
          {selected && <Evidence skill={selected} />}
        </>
      ) : (
        <p className="subtext">
          There are no recognized skills in this posting. Include specific requirements in a new
          analysis.
        </p>
      )}
    </section>
  )
}

export function Recommendations({ item }: { item: Result }) {
  return (
    <section className="panel padded recommendations">
      <div className="row">
        <Sparkles size={19} />
        <h2>Recommended next steps</h2>
      </div>
      <p className="subtext">Add only skills you can demonstrate.</p>
      {item.recommendations.map((r, i) => (
        <details key={r.title} open={i === 0}>
          <summary>
            <span>{i + 1}</span>
            <div>
              <small>{r.priority === 'resume' ? 'Resume tip' : r.priority}</small>
              <h3>{r.title}</h3>
            </div>
            <ChevronDown size={17} />
          </summary>
          <div>
            <p>{r.text}</p>
            {r.project && (
              <div className="practice">
                <span>
                  <Lightbulb size={16} />
                  Practice project
                </span>
                <p>{r.project}</p>
              </div>
            )}
          </div>
        </details>
      ))}
    </section>
  )
}

export function Calculation({ item }: { item: Saved }) {
  return (
    <details className="panel calculation">
      <summary>
        <ClipboardList size={20} />
        <span>How was this score calculated?</span>
        <ChevronDown size={19} />
      </summary>
      <div>
        <p>
          Each available signal adds points equal to its score multiplied by its weight. We rescale the
          weights when a signal is missing. Totals may differ slightly due to rounding.
        </p>
        <ul>
          {signals.map((s) => {
            const c = item.components[s]
            return (
              <li key={s}>
                <div>
                  <h3>{signalInfo[s].label}</h3>
                  <p>{signalInfo[s].description}</p>
                </div>
                <div>
                  {c.score === null ? (
                    'Excluded'
                  ) : (
                    <>
                      {percent(c.score, 2)} × {percent(c.weight * 100, 1)} ={' '}
                      <strong>{c.points.toFixed(2)} pts</strong>
                    </>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
        <div className="between">
          <Link to="/methodology" className="link">
            <BookOpen size={15} /> Methodology
          </Link>
          <strong>Total {percent(item.score, 1)}</strong>
        </div>
      </div>
    </details>
  )
}
