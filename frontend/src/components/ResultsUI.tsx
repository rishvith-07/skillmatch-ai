import { useId } from 'react'
import { useReducedMotion } from 'motion/react'
import * as motion from 'motion/react-m'
import { EvidenceMap } from './EvidenceMap'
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
import { Meter } from './Common'
import '../styles/results.css'

function Dial({ score }: { score: number }) {
  const id = useId().replaceAll(':', '')
  const reduced = useReducedMotion()
  return (
    <div
      className="dial score-ring"
      role="img"
      aria-label={'Compatibility estimate ' + percent(score, 1)}
    >
      <svg viewBox="0 0 220 206" aria-hidden>
        <defs>
          <linearGradient id={id} x1="0" x2="1" y1="1" y2="0">
            <stop stopColor="#4865fa" />
            <stop offset=".5" stopColor="#3584ff" />
            <stop offset="1" stopColor="#20c7ba" />
          </linearGradient>
        </defs>
        {Array.from({ length: 61 }, (_, i) => (
          <line
            key={i}
            transform={'rotate(' + (i * 4.5 - 135) + ' 110 110)'}
            x1="110"
            x2="110"
            y1="7"
            y2={i % 5 === 0 ? 17 : 12}
            stroke={i / 60 <= score / 100 ? 'var(--chart)' : 'var(--line)'}
            strokeWidth={i % 5 === 0 ? 2 : 1}
          />
        ))}
        <path
          d="M48.48 171.52 A87 87 0 1 1 171.52 171.52"
          stroke="var(--track)"
          strokeLinecap="round"
          fill="none"
          strokeWidth="11"
        />
        {score > 0 && (
          <motion.path
            d="M48.48 171.52 A87 87 0 1 1 171.52 171.52"
            stroke={'url(#' + id + ')'}
            strokeLinecap="round"
            fill="none"
            strokeWidth="11"
            initial={reduced ? false : { pathLength: 0 }}
            animate={{ pathLength: score / 100 }}
            transition={{ duration: 1, ease: [0.16, 0.65, 0.27, 1] }}
          />
        )}
        <text x="29" y="203">
          0
        </text>
        <text x="178" y="203">
          100
        </text>
      </svg>
      <div>
        <strong>
          {Number(score.toFixed(1))}
          <small>%</small>
        </strong>
        <span>Compatibility</span>
      </div>
    </div>
  )
}

export function ResultHero({ result }: { result: Result }) {
  const [mode, show] = useState<'Scores' | 'Weights' | 'Points'>('Scores')
  const [active, select] = useState(
    signals.find((s) => result.components[s].score !== null) ?? 'required',
  )
  const component = result.components[active]
  const total = result.skills.length
  const count = result.skills.filter((s) => s.matched).length
  const gaps = result.skills.filter((s) => !s.matched && s.importance === 'required')
  return (
    <section className="panel report-summary">
      <div className="score-block">
        <div className="micro-label">Estimated match</div>
        <Dial score={result.score} />
        <h2>{result.interpretation}</h2>
        <p>
          {total ? (
            <>
              <strong>
                {count} of {total}
              </strong>{' '}
              listed skills found
            </>
          ) : (
            'Based on text similarity alone'
          )}
        </p>
        {result.components.required.score !== null && (
          <span className={gaps.length ? 'gap' : 'good'}>
            {gaps.length ? <CircleAlert size={15} /> : <Check size={15} />}
            {gaps.length
              ? gaps.length + ' required ' + (gaps.length === 1 ? 'gap' : 'gaps')
              : 'All required skills matched'}
          </span>
        )}
      </div>
      <div className="breakdown">
        <div className="between flex-wrap">
          <h2>Score breakdown</h2>
          <div className="switcher mini">
            {(['Scores', 'Weights', 'Points'] as const).map((label) => (
              <button
                key={label}
                type="button"
                aria-pressed={mode === label}
                onClick={() => show(label)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        <div className="signal-table">
          {signals.map((s, i) => {
            const c = result.components[s]
            const value = mode === 'Scores' ? c.score : mode === 'Weights' ? c.weight * 100 : c.points
            return (
              <button
                key={s}
                aria-pressed={s === active}
                type="button"
                onClick={() => select(s)}
                title={signalInfo[s].description}
              >
                <Meter
                  name={signalInfo[s].label}
                  score={c.score === null ? null : value}
                  color={
                    ['var(--chart)', 'var(--chart-2)', 'var(--cyan)', 'var(--violet)', 'var(--chart)'][i]
                  }
                  extra={
                    c.score === null
                      ? 'N/A'
                      : mode === 'Points'
                        ? c.points.toFixed(2) + ' pts'
                        : percent(value, 1)
                  }
                />
              </button>
            )
          })}
        </div>
        <div className="signal-help" aria-live="polite">
          <strong>
            {signalInfo[active].label} ·{' '}
            {component.score === null ? 'Excluded' : component.points.toFixed(2) + ' points'}
          </strong>
          <p>
            {signalInfo[active].description}{' '}
            {component.score === null ? 'Unavailable here. Its weight was redistributed.' : ''}
          </p>
        </div>
      </div>
    </section>
  )
}

export function Evidence({ skill }: { skill: Skill }) {
  return (
    <div className="evidence">
      <span>
        <ScanLine size={15} />
        {skill.name} · {skill.importance}
      </span>
      <p>
        {skill.matched
          ? 'Both texts mention ' + skill.name + ' or a recognized alias.'
          : 'No mention of ' + skill.name + ' or a recognized alias was found in this resume.'}
      </p>
      {skill.job_evidence ? (
        <div className="proof-text">
          {skill.matched && (
            <div>
              <strong>Resume · {skill.section ?? 'Uncategorized'}</strong>
              <p>{skill.evidence ? '“' + skill.evidence + '”' : 'No excerpt available.'}</p>
            </div>
          )}
          <div>
            <strong>Job description</strong>
            <p>“{skill.job_evidence}”</p>
          </div>
        </div>
      ) : (
        <p>Text excerpts were disabled when this analysis was saved.</p>
      )}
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
  const [selected, select] = useState<Skill | undefined>(
    item.skills.find((s) => s.matched) ?? item.skills[0],
  )
  return (
    <section className="panel padded skill-overview">
      <div className="between">
        <h2>Skill evidence</h2>
        <Link className="link" to={(guest ? '/guest' : '') + '/skills?id=' + item.id}>
          Explore gaps <ArrowRight size={15} />
        </Link>
      </div>
      {item.skills.length ? (
        <>
          <p className="subtext">Select a skill to see how the resume supports the requirement.</p>
          <div className="evidence-split">
            <div>
              <EvidenceMap skills={item.skills} chosen={selected} onSelect={select} />
              {selected && <Evidence skill={selected} />}
            </div>
            <div className="all-skills">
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
                          onClick={() => select(s)}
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
            </div>
          </div>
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
