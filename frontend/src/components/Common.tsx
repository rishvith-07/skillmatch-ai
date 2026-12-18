import { Brand } from './Brand'
import type { Snapshot } from '../types'
import * as Dialog from '@radix-ui/react-dialog'
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  Download,
  LoaderCircle,
  Plus,
  X,
  type LucideIcon,
} from 'lucide-react'
import { useReducedMotion } from 'motion/react'
import * as motion from 'motion/react-m'
import { useId, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { exportReport, message, percent } from '../services/api'

export function Loader({ text = 'Loading…', compact = false }: { text?: string; compact?: boolean }) {
  return (
    <div role="status" className={'loader ' + (compact ? 'compact' : '')}>
      <LoaderCircle className="spin" size={22} />
      {text}
    </div>
  )
}
export function Alert({ error, retry }: { error: unknown; retry?: () => void }) {
  return (
    <div role="alert" className="error">
      <AlertCircle size={18} />
      <span>{message(error)}</span>
      {retry && (
        <button type="button" className="link" onClick={retry}>
          Retry
        </button>
      )}
    </div>
  )
}
export function Empty({
  icon: Icon,
  title,
  children,
  action,
  to = '/analyze',
}: {
  icon: LucideIcon
  title: string
  children: ReactNode
  action?: string
  to?: string
}) {
  return (
    <div className="empty">
      <div className="icon-tile">
        <Icon size={25} />
      </div>
      <h2>{title}</h2>
      <p>{children}</p>
      {action && (
        <Link className="btn primary" to={to}>
          {action}
          <ArrowRight size={16} />
        </Link>
      )}
    </div>
  )
}
export function NotFound() {
  return (
    <main className="not-found">
      <Brand />
      <span>404</span>
      <h1>We couldn’t find that page.</h1>
      <p>Check the address or start a fresh analysis.</p>
      <Link to="/" className="btn primary">
        <ArrowLeft size={17} /> Back home
      </Link>
      <Link to="/guest/analyze" className="link">
        Analyze a resume <ArrowRight size={16} />
      </Link>
    </main>
  )
}
export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  wide = false,
}: {
  open: boolean
  onClose: () => void
  title: string
  description: string
  children: ReactNode
  wide?: boolean
}) {
  return (
    <Dialog.Root
      open={open}
      onOpenChange={(visible) => {
        if (!visible) onClose()
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="overlay" />
        <Dialog.Content className={'modal ' + (wide ? 'wide' : '')}>
          <div className="between">
            <Dialog.Title>{title}</Dialog.Title>
            <Dialog.Close aria-label="Close" className="icon-btn">
              <X size={20} />
            </Dialog.Close>
          </div>
          <Dialog.Description className="modal-description">{description}</Dialog.Description>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
export function ScoreRing({
  score,
  label = 'Match score',
  diameter = 162,
}: {
  score: number
  label?: string
  diameter?: number
}) {
  const key = useId().replaceAll(':', '')
  const value = Math.max(0, Math.min(100, score))
  const reduced = useReducedMotion()
  return (
    <div
      className="score-ring"
      style={{ width: diameter }}
      role="img"
      aria-label={label + ' ' + percent(value, 1)}
    >
      <svg viewBox="0 0 164 164" aria-hidden="true">
        <defs>
          <linearGradient id={key} x1="0%" y1="20%" x2="100%" y2="85%">
            <stop offset="0%" stopColor="#52cbec" />
            <stop offset="58%" stopColor="#3779ff" />
            <stop offset="100%" stopColor="#2447d7" />
          </linearGradient>
        </defs>
        <circle cx="82" cy="82" r="69" strokeWidth="12" stroke="var(--track)" fill="none" />
        <motion.circle
          key={score}
          cx="82"
          cy="82"
          r="69"
          transform="rotate(-90 82 82)"
          strokeWidth="12"
          stroke={'url(#' + key + ')'}
          fill="none"
          strokeLinecap={value ? 'round' : 'butt'}
          initial={reduced ? false : { pathLength: 0 }}
          animate={{ pathLength: value / 100 }}
          transition={{ duration: reduced ? 0 : 1.05, ease: [0.2, 0.78, 0.25, 1] }}
        />
      </svg>
      <div>
        <strong className={Number.isInteger(value) ? undefined : 'fractional'}>
          {Number(value.toFixed(1))}
          <small>%</small>
        </strong>
        <span>{label}</span>
      </div>
    </div>
  )
}
export function Meter({
  name,
  score,
  color,
  extra,
}: {
  name: string
  score: number | null
  color?: string
  extra?: string
}) {
  const reduced = useReducedMotion()
  return (
    <div className="meter">
      <div className="between">
        <span>{name}</span>
        <b>{extra ?? percent(score)}</b>
      </div>
      <div className="meter-track">
        <motion.div
          initial={reduced ? false : { scaleX: 0 }}
          animate={{ scaleX: (score ?? 0) / 100 }}
          transition={{ duration: reduced ? 0 : 0.65, ease: 'easeOut' }}
          style={{ background: color, transformOrigin: 'left', width: '100%' }}
        />
      </div>
    </div>
  )
}
export function Tag({ name, matched = true }: { name: string; matched?: boolean }) {
  return (
    <span className={'tag ' + (matched ? 'good' : 'gap')}>
      {matched ? <Check size={14} strokeWidth={2.2} /> : <Plus size={14} />}
      {name}
    </span>
  )
}
export function RoleSelect({
  value,
  onChange,
  options,
  label = 'Choose a role',
}: {
  value: string
  onChange: (value: string) => void
  options: { label: string; value: string }[]
  label?: string
}) {
  return (
    <div className="select-wrap">
      <select
        aria-label={label}
        className="control"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <ChevronDown size={16} />
    </div>
  )
}
export function ExportButton({
  id,
  compact = false,
  snapshot,
}: {
  id: string
  compact?: boolean
  snapshot?: Snapshot
}) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState<unknown>()
  async function download() {
    setBusy(true)
    setError(undefined)
    try {
      await exportReport(id, snapshot)
    } catch (err) {
      setError(err)
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <button
        type="button"
        onClick={download}
        title="Export PDF"
        className={compact ? 'icon-btn' : 'btn secondary'}
        aria-label="Export PDF"
        disabled={busy}
      >
        {busy ? <LoaderCircle className="spin" size={17} /> : <Download size={17} />}
        {!compact && 'Export PDF'}
      </button>
      {!!error && (
        <Modal
          open
          title="Report unavailable"
          description={message(error)}
          onClose={() => setError(undefined)}
        >
          <button className="btn primary" onClick={download}>
            Try again
          </button>
        </Modal>
      )}
    </>
  )
}
