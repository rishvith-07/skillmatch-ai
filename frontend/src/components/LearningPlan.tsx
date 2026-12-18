import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Check, ChevronDown, ListPlus, Plus } from 'lucide-react'
import { useGuestRoute, selectForSave } from '../services/guest'
import { useStepChange, useSteps } from '../services/saved'
import type { Saved } from '../types'
import { Alert } from './Common'
import '../styles/learning.css'

export function LearningPlan({ item }: { item: Saved }) {
  const guest = useGuestRoute()
  const query = useSteps(!guest)
  const change = useStepChange()
  const [practice, mark] = useState<string[]>([])
  const steps = (query.data ?? []).filter((s) => s.analysis_id === item.id)
  const missing = item.skills
    .filter((s) => !s.matched)
    .sort((a, b) => Number(a.importance === 'preferred') - Number(b.importance === 'preferred'))
  if (!missing.length) return null
  const all = steps.length === missing.length
  const completed = guest ? practice.length : steps.filter((s) => s.completed).length
  return (
    <section className="learning-plan panel">
      <div className="plan-title">
        <div>
          <div className="micro-label">Suggested sequence</div>
          <h2>Build your skill roadmap</h2>
          <p>
            Start with the first two required gaps, then the remaining requirements and optional skills.
          </p>
        </div>
        {guest ? (
          <Link
            className="btn secondary"
            to="/login"
            state={{ from: '/save-guest' }}
            onClick={() => selectForSave(item.id)}
          >
            Sign in to save this report <ArrowRight size={15} />
          </Link>
        ) : all ? (
          <Link className="btn secondary" to="/roadmap">
            Open roadmap <ArrowRight size={16} />
          </Link>
        ) : (
          <button
            type="button"
            className="btn secondary"
            disabled={change.isPending || query.isLoading}
            onClick={() => change.mutate({ id: item.id })}
          >
            <ListPlus size={16} />
            Save all steps
          </button>
        )}
      </div>
      {!guest && query.error && <Alert error={query.error} retry={() => query.refetch()} />}
      <div className="plan-progress">
        <span>
          {completed} of {missing.length} practiced
        </span>
        <span>
          {guest
            ? 'Temporary checklist · Clears when you leave this page'
            : 'Self-reported · Completion doesn’t change your score'}
        </span>
      </div>
      <ol>
        {missing.map((s, i) => {
          const entry = steps.find((step) => step.skill === s.name)
          const done = guest ? practice.includes(s.name) : !!entry?.completed
          function toggle() {
            if (guest) mark(done ? practice.filter((name) => name !== s.name) : [...practice, s.name])
            else change.mutate({ id: item.id, skill: s.name, completed: !done })
          }
          return (
            <li key={s.name}>
              <button
                type="button"
                role="checkbox"
                className="step-done"
                aria-label={'Practice ' + s.name}
                aria-checked={done}
                onClick={toggle}
                disabled={change.isPending}
                title={guest ? 'Mark practiced for this page' : 'Save step and toggle completion'}
              >
                <span>{done ? <Check size={14} /> : i + 1}</span>
              </button>
              <details open={i === 0}>
                <summary>
                  <strong>{s.name}</strong>
                  <span className={'step-priority ' + s.importance}>
                    {s.importance === 'preferred'
                      ? 'Optional'
                      : i < 2
                        ? 'High priority'
                        : 'Medium priority'}
                  </span>
                  <ChevronDown size={17} />
                </summary>
                <p>{s.project}</p>
              </details>
              {!guest && (
                <button
                  className="icon-btn"
                  type="button"
                  disabled={change.isPending}
                  aria-label={
                    (entry ? 'Remove ' : 'Save ') + s.name + (entry ? ' from roadmap' : ' to roadmap')
                  }
                  title={entry ? 'Remove step' : 'Save step'}
                  aria-pressed={!!entry}
                  onClick={() => change.mutate({ id: item.id, skill: s.name, selected: !entry })}
                >
                  {entry ? <Check size={17} /> : <Plus size={17} />}
                </button>
              )}
            </li>
          )
        })}
      </ol>
    </section>
  )
}
