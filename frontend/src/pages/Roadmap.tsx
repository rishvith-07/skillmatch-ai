import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowUpRight, Check, ListChecks, Trash2 } from 'lucide-react'
import { Alert, Empty, Loader, Meter } from '../components/Common'
import { PageHeading } from '../components/WorkUI'
import { useStepChange, useSteps } from '../services/saved'
import '../styles/roadmap.css'

export default function Roadmap() {
  const query = useSteps(),
    change = useStepChange()
  const [filter, setFilter] = useState('all')
  const items = query.data ?? []
  const done = items.filter((s) => s.completed).length
  return (
    <>
      <PageHeading
        title="Skill roadmap"
        subtitle="Practice projects from your saved skill gaps. You mark what you’ve done."
      >
        <Link className="btn primary" to="/skills">
          Explore gaps <ArrowUpRight size={17} />
        </Link>
      </PageHeading>
      {query.error ? (
        <Alert error={query.error} retry={() => query.refetch()} />
      ) : query.isPending ? (
        <Loader />
      ) : !items.length ? (
        <div className="panel">
          <Empty
            icon={ListChecks}
            title="Plan your first practice project"
            action="Review skill gaps"
            to="/skills"
          >
            Save a missing skill or an entire learning sequence from any of your results.
          </Empty>
        </div>
      ) : (
        <div className="stack">
          <section className="panel padded progress-head">
            <div>
              <h2>
                {done} of {items.length} projects completed
              </h2>
              <p className="subtext">
                Self-reported practice. This checklist does not certify proficiency or change your match
                score.
              </p>
            </div>
            <Meter name="Practice progress" score={(100 * done) / items.length} color="var(--chart-2)" />
          </section>
          <div className="between flex-wrap">
            <div className="switcher">
              {['all', 'open', 'completed'].map((v) => (
                <button key={v} aria-pressed={filter === v} onClick={() => setFilter(v)}>
                  {v === 'open' ? 'To do' : v === 'all' ? 'All steps' : 'Completed'}
                </button>
              ))}
            </div>
          </div>
          {(['high', 'medium', 'optional'] as const).map((priority, index) => {
            const shown = items.filter(
              (t) =>
                t.priority === priority &&
                (filter === 'all' || t.completed === (filter === 'completed')),
            )
            if (!shown.length) return null
            return (
              <section key={priority} className="path-section">
                <h2>
                  <span>0{index + 1}</span>
                  {['High priority', 'Medium priority', 'Optional skills'][index]}
                </h2>
                <div className="panel">
                  {shown.map((t) => (
                    <div className="path-step" key={t.analysis_id + t.skill}>
                      <button
                        className="path-check"
                        role="checkbox"
                        aria-label={'Complete ' + t.skill + ' for ' + t.role}
                        aria-checked={t.completed}
                        disabled={change.isPending}
                        onClick={() =>
                          change.mutate({ id: t.analysis_id, skill: t.skill, completed: !t.completed })
                        }
                      >
                        <span>{t.completed && <Check size={15} />}</span>
                      </button>
                      <div>
                        <h3>{t.skill}</h3>
                        <p>{t.project}</p>
                        <Link to={'/results/' + t.analysis_id} className="link">
                          {[t.role, t.company].filter(Boolean).join(' · ')} <ArrowUpRight size={14} />
                        </Link>
                      </div>
                      <button
                        disabled={change.isPending}
                        className="icon-btn"
                        aria-label={'Remove ' + t.skill + ' from roadmap'}
                        onClick={() =>
                          change.mutate({ id: t.analysis_id, skill: t.skill, selected: false })
                        }
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  ))}
                </div>
              </section>
            )
          })}
          {((filter === 'open' && done === items.length) || (filter === 'completed' && !done)) && (
            <p>No steps in this view.</p>
          )}
        </div>
      )}
    </>
  )
}
