import { BookmarkButton } from './AccountControls'
import { useGuestRoute, useGuest } from '../services/guest'
import { useState, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ArrowRight, ChevronRight, FileSearch, LoaderCircle, Plus, Trash2 } from 'lucide-react'
import { displayDate, percent, useAnalysis, useRecent } from '../services/api'
import { Alert, Empty, ExportButton, Loader, Modal, RoleSelect } from './Common'
import type { Saved, Summary } from '../types'

export function PageHeading({
  title,
  subtitle,
  children,
}: {
  title: string
  subtitle?: ReactNode
  children?: ReactNode
}) {
  return (
    <div className="page-heading">
      <div>
        <h1>{title}</h1>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {children && <div className="heading-actions">{children}</div>}
    </div>
  )
}
export function AnalyzeLink({ title = 'New analysis' }: { title?: string }) {
  const guest = useGuestRoute()
  return (
    <Link className="btn primary" to={guest ? '/guest/analyze' : '/analyze'}>
      <Plus size={18} />
      {title}
    </Link>
  )
}
export function ScoreBadge({ score }: { score: number }) {
  return (
    <span className={'score-badge ' + (score >= 75 ? 'good' : score >= 45 ? 'gap' : 'low')}>
      {percent(score, 1)}
    </span>
  )
}
export function EntryList({ items, remove }: { items: Summary[]; remove?: (item: Summary) => void }) {
  return (
    <ul className="entries">
      {items.map((row) => (
        <li key={row.id}>
          <Link to={'/results/' + row.id} className="entry-main">
            <span className="entry-monogram">{row.role[0]?.toUpperCase()}</span>
            <div className="entry-title">
              <strong>{row.role}</strong>
              <span>{[row.company, displayDate(row.created_at)].filter(Boolean).join(' · ')}</span>
            </div>
            <span className="entry-skills">
              {row.matched} matched · {row.missing} gaps
            </span>
            <ScoreBadge score={row.score} />
            {!remove && <ChevronRight size={17} />}
          </Link>
          <div className="entry-actions">
            <BookmarkButton compact item={row} />
            {remove && (
              <>
                <ExportButton id={row.id} compact />
                <button
                  type="button"
                  title="Delete analysis"
                  aria-label={'Delete ' + row.role}
                  className="icon-btn"
                  onClick={() => remove(row)}
                >
                  <Trash2 size={17} />
                </button>
              </>
            )}
          </div>
        </li>
      ))}
    </ul>
  )
}
export function ConfirmDelete({
  title,
  description,
  action,
  close,
}: {
  title: string
  description: string
  action: () => Promise<void>
  close: () => void
}) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState<unknown>()
  async function confirm() {
    setBusy(true)
    try {
      await action()
      close()
    } catch (err) {
      setError(err)
      setBusy(false)
    }
  }
  return (
    <Modal
      open
      title={title}
      description={description}
      onClose={() => {
        if (!busy) close()
      }}
    >
      {!!error && <Alert error={error} />}
      <div className="flex flex-wrap justify-end gap-3 mt-5">
        <button type="button" disabled={busy} className="btn secondary" onClick={close}>
          Cancel
        </button>
        <button type="button" disabled={busy} className="btn danger" onClick={confirm}>
          {busy && <LoaderCircle className="spin" size={16} />}Delete permanently
        </button>
      </div>
    </Modal>
  )
}
export function AnalysisPicker({ children }: { children: (item: Saved) => ReactNode }) {
  const guest = useGuestRoute()
  const memory = useGuest()
  const [params] = useSearchParams()
  if (guest) {
    const report = memory.reports.find((s) => s.analysis.id === params.get('id'))
    if (!report)
      return (
        <Empty
          icon={FileSearch}
          title="Guest report unavailable"
          to="/guest/analyze"
          action="Start an analysis"
        >
          Start a new analysis to compare its scores.
        </Empty>
      )
    return (
      <div className="stack">
        <Link to={'/guest/results/' + report.analysis.id} className="link">
          Full report <ArrowRight size={15} />
        </Link>
        {children(report.analysis)}
      </div>
    )
  }
  return <AccountPicker>{children}</AccountPicker>
}
function AccountPicker({ children }: { children: (item: Saved) => ReactNode }) {
  const recent = useRecent()
  const [params, setParams] = useSearchParams()
  const items = recent.data?.items ?? []
  const id = params.get('id') || items[0]?.id
  const active = useAnalysis(id)
  if (recent.error || active.error)
    return (
      <div className="stack">
        <Alert error={recent.error || active.error} />
        <Link className="link" to="/history">
          Open history <ArrowRight size={16} />
        </Link>
      </div>
    )
  if (recent.isPending || (id && active.isPending)) return <Loader />
  if (!id || !active.data)
    return (
      <section className="panel">
        <Empty icon={FileSearch} title="No analysis selected" action="Start an analysis">
          Analyze your first job to see your own results here.
        </Empty>
      </section>
    )
  const choices = items.some((r) => r.id === id) ? items : [active.data, ...items]
  return (
    <>
      <div className="record-picker">
        <RoleSelect
          label="Saved analysis"
          value={id}
          onChange={(value) => setParams({ id: value })}
          options={choices.map((item) => ({
            label: [item.role, item.company, displayDate(item.created_at), percent(item.score, 1)]
              .filter(Boolean)
              .join(' · '),
            value: item.id,
          }))}
        />
        <Link to={'/results/' + id} className="link">
          Full report <ArrowRight size={16} />
        </Link>
      </div>
      <div className="stack" key={active.data.id}>
        {children(active.data)}
      </div>
    </>
  )
}
