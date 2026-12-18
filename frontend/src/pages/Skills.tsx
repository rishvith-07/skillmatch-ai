import { LearningPlan } from '../components/LearningPlan'
import { useDesk } from '../services/guest'
import { Link, useSearchParams } from 'react-router-dom'
import { useState } from 'react'
import { CheckCircle2, ChevronDown, CircleMinus, Search } from 'lucide-react'
import { RoleSelect } from '../components/Common'
import { Evidence, Recommendations } from '../components/ResultsUI'
import { AnalysisPicker, AnalyzeLink, PageHeading } from '../components/WorkUI'
import type { Saved } from '../types'

function SkillGroups({ item }: { item: Saved }) {
  const [status, setStatus] = useState('all'),
    [priority, setPriority] = useState('all'),
    [text, setText] = useState('')
  const skills = item.skills.filter(
    (s) =>
      (status === 'all' || (status === 'matched') === s.matched) &&
      (priority === 'all' || s.importance === priority) &&
      [s.name, s.category].join(' ').toLowerCase().includes(text.trim().toLowerCase()),
  )
  return (
    <div className="analysis-columns skills-columns">
      <section className="panel padded skill-groups">
        <h2>Skill evidence</h2>
        <p className="subtext">
          Check the excerpts against your actual work. Mentions alone cannot show proficiency.
        </p>
        <div className="skill-filters">
          <label className="search-input">
            <Search size={17} />
            <input
              type="search"
              aria-label="Find a skill"
              className="control"
              placeholder="Search skills or categories"
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
          </label>
          <RoleSelect
            label="Filter by status"
            value={status}
            onChange={setStatus}
            options={[
              { value: 'all', label: 'All skills' },
              { value: 'missing', label: 'Missing' },
              { value: 'matched', label: 'Matched' },
            ]}
          />
          <RoleSelect
            label="Filter by importance"
            value={priority}
            onChange={setPriority}
            options={[
              { value: 'all', label: 'All priorities' },
              { value: 'required', label: 'Required' },
              { value: 'preferred', label: 'Preferred' },
            ]}
          />
        </div>
        {!skills.length && <p className="muted">No skills match this selection.</p>}
        {[false, true].map((matched) => {
          const group = skills
            .filter((s) => s.matched === matched)
            .sort((a, b) => Number(a.importance === 'preferred') - Number(b.importance === 'preferred'))
          if (!group.length) return null
          return (
            <div className="skill-part" key={String(matched)}>
              <h3>
                {matched ? 'Matched' : 'Missing'} <span>{group.length}</span>
              </h3>
              {group.map((s) => (
                <details key={s.name}>
                  <summary>
                    {s.matched ? (
                      <CheckCircle2 size={18} color="var(--good)" />
                    ) : (
                      <CircleMinus
                        size={18}
                        color={s.importance === 'required' ? 'var(--bad)' : 'var(--warn)'}
                      />
                    )}
                    <div>
                      <strong>{s.name}</strong>
                      <p>{s.category}</p>
                    </div>
                    <span className={'priority ' + s.importance}>{s.importance}</span>
                    <ChevronDown size={16} />
                  </summary>
                  <Evidence skill={s} />
                </details>
              ))}
            </div>
          )
        })}
      </section>
      <div className="stack">
        <LearningPlan item={item} />
        <Recommendations item={item} />
      </div>
    </div>
  )
}

export default function Skills() {
  const { guest, memory } = useDesk()
  const [params] = useSearchParams()
  const snapshot = memory.reports.find((row) => row.analysis.id === params.get('id'))
  return (
    <>
      <PageHeading title="Skill gaps" subtitle="Find the requirements that need stronger evidence.">
        <AnalyzeLink />
      </PageHeading>
      {guest ? (
        snapshot ? (
          <>
            <Link className="link" to={'/guest/results/' + snapshot.analysis.id}>
              Full report
            </Link>
            <SkillGroups item={snapshot.analysis} />
          </>
        ) : (
          <p>This guest report has expired. Start a new analysis.</p>
        )
      ) : (
        <AnalysisPicker>{(item) => <SkillGroups item={item} />}</AnalysisPicker>
      )}
    </>
  )
}
