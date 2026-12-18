import { BookmarkButton } from '../components/AccountControls'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  ArrowDown,
  ArrowLeftRight,
  ArrowRight,
  ArrowUp,
  ArrowUpDown,
  ChevronDown,
  LoaderCircle,
  Medal,
  Plus,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react'
import { Alert, Loader, Meter, Tag } from '../components/Common'
import { JobEditor, ResumeEditor } from '../components/Editors'
import { AnalyzeLink, PageHeading, ScoreBadge } from '../components/WorkUI'
import { api, percent } from '../services/api'
import { useDesk, storeReports } from '../services/guest'
import type { Job, Saved, Snapshot } from '../types'
import '../styles/compare.css'
import '../styles/results.css'

const empty = { role: '', company: '', description: '' }
const required = (row: Saved) => row.components.required.score
const gaps = (row: Saved) => row.skills.filter((s) => !s.matched).length
const columns = { role: 'Role', score: 'Match', required: 'Required', gaps: 'Gaps' }
type Sort = keyof typeof columns
function Ranking({ items, edit, canEdit }: { items: Saved[]; edit: () => void; canEdit: boolean }) {
  const { base, guest } = useDesk()
  const [sort, setSort] = useState<Sort>('score')
  const [asc, setAsc] = useState(false)
  const [selected, select] = useState(0)
  const active = items[selected],
    best = items[0]
  function order(col: Sort) {
    setAsc(col === sort ? !asc : ['role', 'gaps'].includes(col))
    setSort(col)
  }
  function number(row: Saved) {
    return sort === 'score' ? row.score : sort === 'required' ? (required(row) ?? -1) : gaps(row)
  }
  const ordered = [...items].sort(
    (a, b) => (asc ? 1 : -1) * (sort === 'role' ? a.role.localeCompare(b.role) : number(a) - number(b)),
  )
  const common = best.skills.filter(
    (s) => !s.matched && items.every((item) => item.skills.some((t) => !t.matched && s.name === t.name)),
  )
  const tied = best.score === items[1].score
  return (
    <>
      <PageHeading
        title="Job ranking"
        subtitle={
          'Compared ' +
          items.length +
          (guest
            ? ' opportunities in this tab.'
            : ' opportunities. Each report is saved in your history.')
        }
      >
        <button className="btn secondary" onClick={edit}>
          <RotateCcw size={17} />
          {canEdit ? 'Edit inputs' : 'New comparison'}
        </button>
        <AnalyzeLink />
      </PageHeading>
      <div className="stack">
        <div className="panel padded best-match">
          <div className="icon-tile">
            <Medal size={23} />
          </div>
          <div>
            <span className="micro-label">{tied ? 'Tied for best match' : 'Best estimated match'}</span>
            <h2>
              {best.role}
              {best.company && ' · ' + best.company}
            </h2>
            <p>
              {required(best) !== null
                ? 'Your resume covers ' + percent(required(best)) + ' of this role’s required skills. '
                : ''}
              {tied
                ? 'The highest scores are equal. Check the individual gaps before prioritizing a role.'
                : 'Its weighted score leads the next opportunity by ' +
                  Number((best.score - items[1].score).toFixed(1)) +
                  ' points.'}{' '}
              Review the gaps below.
            </p>
          </div>
          <strong>{percent(best.score, 1)}</strong>
        </div>
        {items.some((i) => !i.semantic_model) && (
          <div className="note">
            Semantic similarity was unavailable for one or more roles. Rankings use the available signals
            for each job.
          </div>
        )}
        <section className="shortlist">
          {items.map((row, i) => (
            <article key={row.id} className={'panel ' + (row.id === active.id ? 'current' : '')}>
              <div className="between">
                <span className="rank-order">Rank {i + 1}</span>
                {!guest && <BookmarkButton compact item={row} />}
              </div>
              <button
                type="button"
                aria-pressed={row.id === active.id}
                aria-label={'Inspect rank ' + (i + 1) + ' ' + row.role}
                onClick={() => select(i)}
              >
                <span>{row.role}</span>
                <small>{row.company || 'Company unspecified'}</small>
                <strong>{percent(row.score, 1)}</strong>
                <span>
                  {percent(required(row), 1)} required · {gaps(row)} gaps
                </span>
              </button>
            </article>
          ))}
        </section>
        <section className="panel common-gaps">
          <h2>Gaps across all roles</h2>
          <div className="tag-list">
            {common.length ? (
              common.map((skill) => <Tag name={skill.name} matched={false} key={skill.name} />)
            ) : (
              <p>No single skill is missing across every role.</p>
            )}
          </div>
        </section>
        <div className="content-grid ranking-grid">
          <section className="panel padded">
            <h2>Compatibility by role</h2>
            <p className="subtext">Select a bar to inspect a role.</p>
            <div className="rank-bars">
              {items.map((row, i) => (
                <button key={row.id} aria-pressed={i === selected} onClick={() => select(i)}>
                  <Meter
                    name={i + 1 + '. ' + row.role + (row.company ? ' · ' + row.company : '')}
                    score={row.score}
                    extra={percent(row.score, 1)}
                    color={selected === i ? 'var(--chart)' : 'var(--muted)'}
                  />
                </button>
              ))}
            </div>
          </section>
          <section className="panel padded ranked-gaps">
            <h2>{active.role}</h2>
            <p className="subtext">
              {[active.company, active.interpretation].filter(Boolean).join(' · ')}
            </p>
            {['required', 'preferred'].map((p) => {
              const missing = active.skills.filter((s) => s.importance === p && !s.matched)
              return (
                <div key={p} className="skill-part">
                  <h3>{p === 'required' ? 'Required' : 'Preferred'} gaps</h3>
                  {missing.length ? (
                    <div className="tag-list">
                      {missing.map((s) => (
                        <Tag key={s.name} name={s.name} matched={false} />
                      ))}
                    </div>
                  ) : (
                    <p className="subtext">
                      {active.skills.some((s) => s.importance === p)
                        ? 'All matched.'
                        : 'No skills identified in this category.'}
                    </p>
                  )}
                </div>
              )
            })}
            <Link className="link" to={base + '/results/' + active.id}>
              View full analysis <ArrowRight size={16} />
            </Link>
          </section>
        </div>
        <section className="panel ranking-table">
          <div className="panel-title">
            <h2>Compare signals</h2>
          </div>
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  {(Object.keys(columns) as Sort[]).map((k) => {
                    const Icon = sort === k ? (asc ? ArrowUp : ArrowDown) : ArrowUpDown
                    return (
                      <th key={k} aria-sort={sort === k ? (asc ? 'ascending' : 'descending') : 'none'}>
                        <button onClick={() => order(k)}>
                          {columns[k]} <Icon size={13} />
                        </button>
                      </th>
                    )
                  })}
                </tr>
              </thead>
              <tbody>
                {ordered.map((row) => (
                  <tr key={row.id}>
                    <td>
                      <Link to={base + '/results/' + row.id}>
                        {row.role}
                        <span>{row.company}</span>
                      </Link>
                    </td>
                    <td>
                      <ScoreBadge score={row.score} />
                    </td>
                    <td>{percent(required(row), 1)}</td>
                    <td>{gaps(row)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </>
  )
}
export default function Compare() {
  const [params, setParams] = useSearchParams()
  const { draft, account, setDraft, guest, memory } = useDesk()
  const limit = guest ? 3 : 10
  const start = draft?.analysisId === params.get('from') ? draft : null
  const previous = guest && params.has('ranked') ? memory.comparison : undefined
  const [resume, setResume] = useState(start?.resume ?? previous?.resume ?? '')
  const [jobs, setJobs] = useState<Job[]>(previous?.jobs ?? [start?.job ?? empty, empty])
  const [busy, setBusy] = useState(false),
    [parsing, setParsing] = useState(false)
  // A bookmark contains only report IDs. Access to every report is checked by the API.
  const group = guest ? '' : (params.get('reports') ?? '')
  const valid = /^[a-f0-9]{32}(,[a-f0-9]{32}){1,9}$/.test(group)
  const ranking = useQuery({
    queryKey: ['account', 'ranking', group],
    enabled: valid,
    queryFn: async () => {
      const rows = await Promise.all(group.split(',').map((id) => api<Saved>('/analyses/' + id)))
      return rows.sort((a, b) => b.score - a.score)
    },
  })
  const [revision, setRevision] = useState(0)
  const [attempted, setAttempted] = useState(false),
    [error, setError] = useState<unknown>()
  const cache = useQueryClient()
  function reset() {
    setJobs([empty, empty])
    setResume('')
    setError(undefined)
    setParams({}, { replace: true })
    setDraft(null)
    setAttempted(false)
    setRevision((n) => n + 1)
  }
  async function compare(e: FormEvent) {
    e.preventDefault()
    setAttempted(true)
    setError(undefined)
    if (
      busy ||
      parsing ||
      resume.trim().length < 20 ||
      jobs.some((j) => j.description.trim().length < 20)
    )
      return
    setBusy(true)
    try {
      if (guest) {
        const reports = await api<Snapshot[]>('/guest/compare', 'POST', { resume, jobs })
        if (!storeReports(reports, memory.generation, { resume, jobs })) return
        setDraft(null)
        setParams({ ranked: '1' })
        window.scrollTo(0, 0)
        return
      }
      const rows = await api<Saved[]>('/compare', 'POST', { resume, jobs })
      void cache.invalidateQueries({ queryKey: ['account'] })
      for (const row of rows) cache.setQueryData(['account', 'analysis', row.id], row)
      const ids = rows.map((row) => row.id).join(',')
      cache.setQueryData(['account', 'ranking', ids], rows)
      setParams({ reports: ids })
      window.scrollTo(0, 0)
    } catch (err) {
      setError(err)
    } finally {
      setBusy(false)
    }
  }
  if (group && (!valid || ranking.error))
    return (
      <div className="stack">
        <Alert
          error={new Error('This comparison is no longer available. A report may have been deleted.')}
        />
        <button type="button" className="btn primary self-start" onClick={reset}>
          New comparison
        </button>
      </div>
    )
  if (valid && !ranking.data) return <Loader text="Opening comparison…" />
  const items = guest
    ? params.has('ranked') && memory.reports.length > 1
      ? memory.reports.map((row) => row.analysis)
      : null
    : ranking.data
  if (items)
    return (
      <Ranking
        items={items}
        canEdit={!!resume}
        edit={() => {
          setParams({}, { replace: true })
          window.scrollTo(0, 0)
        }}
      />
    )
  return (
    <>
      <PageHeading
        title="Compare jobs"
        subtitle={'Rank 2 to ' + limit + ' opportunities using the same resume.'}
      >
        <button className="btn secondary" type="button" onClick={reset} disabled={parsing || busy}>
          <RotateCcw size={16} />
          Reset
        </button>
      </PageHeading>
      <form onSubmit={compare} className="stack">
        <fieldset disabled={busy} className="stack">
          <ResumeEditor
            key={revision}
            compact
            busy={parsing}
            setBusy={setParsing}
            value={resume}
            onChange={setResume}
            error={
              attempted && resume.trim().length < 20
                ? 'Add at least 20 characters of resume text.'
                : undefined
            }
          />
          <div className="content-grid compare-editors">
            {jobs.map((job, i) => (
              <JobEditor
                key={i}
                number={i + 1}
                job={job}
                onChange={(v) => setJobs(jobs.map((j, k) => (k === i ? v : j)))}
                error={
                  attempted && job.description.trim().length < 20
                    ? 'Add at least 20 characters of job description.'
                    : undefined
                }
                remove={jobs.length > 2 ? () => setJobs(jobs.filter((_, k) => k !== i)) : undefined}
              />
            ))}
          </div>
          {jobs.length < limit ? (
            <button className="add-job" type="button" onClick={() => setJobs([...jobs, empty])}>
              <Plus size={17} /> Add job{' '}
              <span>
                {jobs.length} / {limit}
              </span>
            </button>
          ) : (
            <p className="muted row">
              <ChevronDown size={16} />
              All {limit} job slots are filled.{' '}
              {guest && (
                <Link className="link" to="/register">
                  Compare up to 10 with an account
                </Link>
              )}
            </p>
          )}
        </fieldset>
        {!!error && <Alert error={error} />}
        <div className="form-actions">
          <div>
            <ShieldCheck size={19} />
            <p>
              {guest
                ? 'Results stay in this tab until you refresh or the session expires.'
                : 'Each result is saved in your history ' +
                  (account?.save_evidence ? 'with supporting excerpts.' : 'without text excerpts.')}{' '}
              Source documents are discarded.
            </p>
          </div>
          <button className="btn primary large" type="submit" disabled={busy || parsing}>
            {busy ? (
              <>
                <LoaderCircle className="spin" size={18} />
                Comparing roles…
              </>
            ) : (
              <>
                <ArrowLeftRight size={18} />
                Rank jobs
              </>
            )}
          </button>
        </div>
      </form>
    </>
  )
}
