import { useGuestRoute } from '../services/guest'
import { useEffect, useId, useRef, useState, type DragEvent } from 'react'
import {
  BriefcaseBusiness,
  CheckCircle2,
  CloudUpload,
  FileText,
  LoaderCircle,
  Trash2,
  X,
} from 'lucide-react'
import { api, message } from '../services/api'
import { Alert } from './Common'
import { Field } from './Fields'
import type { Job, Parsed } from '../types'
import '../styles/editors.css'

function ExtractedSkills({ text, guest }: { text: string; guest: boolean }) {
  const [response, setResponse] = useState<{ text: string; skills?: string[]; error?: string }>()
  const [retry, again] = useState(0)
  useEffect(() => {
    if (!text.trim()) return
    let live = true
    const timer = window.setTimeout(() => {
      void api<{ name: string }[]>(guest ? '/guest/skills' : '/skills', 'POST', { text })
        .then((rows) => {
          if (live) setResponse({ text, skills: rows.map((row) => row.name) })
        })
        .catch((error) => {
          if (live) setResponse({ text, error: message(error) })
        })
    }, 550)
    return () => {
      live = false
      window.clearTimeout(timer)
    }
  }, [text, guest, retry])
  const names = response?.text === text ? response.skills : undefined
  const problem = response?.text === text ? response.error : null
  return (
    <div className="detected-skills" aria-live="polite">
      {problem ? (
        <p>
          {problem}{' '}
          <button className="link" type="button" onClick={() => again((v) => v + 1)}>
            Retry preview
          </button>
        </p>
      ) : !names ? (
        <p>Checking for skills…</p>
      ) : (
        <>
          <strong>
            {names.length ? names.length + ' skills detected' : 'No listed skills recognized yet'}
          </strong>
          <div>
            {names.slice(0, 10).map((name) => (
              <span key={name}>{name}</span>
            ))}
          </div>
          {names.length > 10 && (
            <details>
              <summary>Show {names.length - 10} more</summary>
              <p>{names.slice(10).join(' · ')}</p>
            </details>
          )}
        </>
      )}
    </div>
  )
}

type ResumeProps = {
  value: string
  onChange: (value: string) => void
  error?: string
  busy: boolean
  setBusy: (state: boolean) => void
  compact?: boolean
}
export function ResumeEditor({ value, onChange, error, busy, setBusy, compact = false }: ResumeProps) {
  const guest = useGuestRoute()
  const input = useRef<HTMLInputElement>(null)
  const pasted = useRef('')
  const id = useId()
  const [manual, setManual] = useState(!!value)
  const [dragging, drag] = useState(false)
  const [file, setFile] = useState('')
  const [problem, setProblem] = useState('')
  async function upload(selected: File | undefined) {
    drag(false)
    if (!selected || busy) return
    setProblem('')
    if (!/\.(pdf|docx|txt)$/i.test(selected.name)) {
      setProblem('Select a PDF, DOCX or TXT file.')
      return
    }
    if (!selected.size || selected.size > 5 * 1024 * 1024) {
      setProblem('Choose a non-empty file up to 5 MB.')
      return
    }
    const form = new FormData()
    form.append('file', selected)
    setBusy(true)
    try {
      const result = await api<Parsed>(guest ? '/guest/parse' : '/parse', 'POST', form)
      onChange(result.text)
      pasted.current = ''
      setFile(selected.name)
      setManual(true)
    } catch (err) {
      setProblem(message(err))
    } finally {
      setBusy(false)
    }
  }
  function clear() {
    pasted.current = ''
    setFile('')
    onChange('')
    setProblem('')
    setManual(false)
  }
  function drop(e: DragEvent) {
    e.preventDefault()
    if (e.dataTransfer.files.length > 1) {
      drag(false)
      setProblem('Choose one resume at a time.')
      return
    }
    void upload(e.dataTransfer.files[0])
  }
  return (
    <section className={'panel padded resume-editor editor ' + (compact ? 'compact-editor' : '')}>
      <div className="editor-title">
        <span>
          <FileText size={19} />
        </span>
        <h2>Your resume</h2>
        {(file || value) && (
          <button type="button" className="text-control" disabled={busy} onClick={clear}>
            <X size={14} /> Clear
          </button>
        )}
      </div>
      <input
        ref={input}
        type="file"
        name="resume"
        hidden
        aria-label="Resume file"
        accept=".pdf,.docx,.txt"
        onChange={(e) => {
          void upload(e.target.files?.[0])
          e.target.value = ''
        }}
      />
      {!file && (
        <div className="switcher">
          <button
            type="button"
            aria-pressed={!manual}
            onClick={() => {
              if (manual) {
                pasted.current = value
                onChange('')
              }
              setManual(false)
              setProblem('')
            }}
            disabled={busy}
          >
            Upload file
          </button>
          <button
            type="button"
            aria-pressed={manual}
            onClick={() => {
              if (!manual) onChange(pasted.current)
              setManual(true)
              setProblem('')
            }}
            disabled={busy}
          >
            Paste text
          </button>
        </div>
      )}
      {busy ? (
        <div className="dropzone" role="status">
          <LoaderCircle className="spin" size={26} />
          <strong>Extracting resume text…</strong>
        </div>
      ) : !manual ? (
        <button
          type="button"
          className={'dropzone ' + (dragging ? 'dragging' : '')}
          onClick={() => input.current?.click()}
          onDragOver={(e) => {
            e.preventDefault()
            drag(true)
          }}
          onDragLeave={() => drag(false)}
          onDrop={drop}
        >
          <span className="upload-icon">
            <CloudUpload size={28} />
          </span>
          <strong>Drop your resume here</strong>
          <span>
            or <span className="link">browse files</span> on this device
          </span>
          <small>PDF, DOCX or TXT · Up to 5 MB</small>
        </button>
      ) : (
        <>
          {file && (
            <div className="extracted">
              <CheckCircle2 size={17} />
              <span>{file}</span>
              <small>Text extracted</small>
            </div>
          )}
          <div className="form-field editor-text">
            <div className="between">
              <label htmlFor={id}>{file ? 'Review extracted text' : 'Resume text'}</label>
              <span>{value.length.toLocaleString('en')} / 40,000</span>
            </div>
            <textarea
              id={id}
              className="control"
              value={value}
              aria-invalid={!!error}
              onChange={(e) => onChange(e.target.value)}
              maxLength={40000}
              placeholder="Paste your resume, including your skills, work experience and projects…"
              spellCheck={false}
            />
          </div>
          {file && (
            <button type="button" className="link self-start" onClick={() => input.current?.click()}>
              Replace file
            </button>
          )}
        </>
      )}
      {!!value.trim() && manual && !busy && <ExtractedSkills text={value} guest={guest} />}
      {problem && <Alert error={new Error(problem)} />}
      {error && (
        <span className="field-error" role="alert">
          {error}
        </span>
      )}
      {!manual && !busy && (
        <p className="editor-hint">
          Use a searchable PDF with up to 25 pages. For a scan, paste the text instead.
        </p>
      )}
    </section>
  )
}

export function JobEditor({
  job,
  onChange,
  number,
  error,
  remove,
}: {
  job: Job
  onChange: (job: Job) => void
  number?: number
  error?: string
  remove?: () => void
}) {
  const id = useId()
  return (
    <section className="panel padded editor">
      <div className="editor-title">
        <span>
          <BriefcaseBusiness size={19} />
        </span>
        <h2>{number ? 'Job ' + number : 'Target job'}</h2>
        {remove && (
          <button
            type="button"
            className="icon-btn"
            aria-label={'Remove job ' + number}
            onClick={remove}
          >
            <Trash2 size={17} />
          </button>
        )}
      </div>
      <div className="job-labels">
        <Field
          label="Role (optional)"
          value={job.role}
          maxLength={100}
          onChange={(e) => onChange({ ...job, role: e.target.value })}
          placeholder="Frontend Engineer"
        />
        <Field
          label="Company (optional)"
          value={job.company}
          maxLength={100}
          onChange={(e) => onChange({ ...job, company: e.target.value })}
          placeholder="Company name"
        />
      </div>
      <div className="form-field editor-text">
        <div className="between">
          <label htmlFor={id}>Job description{number ? ' ' + number : ''}</label>
          <span>{job.description.length.toLocaleString('en')} / 16,000</span>
        </div>
        <textarea
          id={id}
          value={job.description}
          className="control"
          aria-invalid={!!error}
          maxLength={16000}
          onChange={(e) => onChange({ ...job, description: e.target.value })}
          placeholder="Paste the full job description, including responsibilities, required skills and preferred qualifications…"
        />
        {error && (
          <span className="field-error" role="alert">
            {error}
          </span>
        )}
      </div>
    </section>
  )
}
