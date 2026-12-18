import { useState, type FormEvent } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { FileInput, LoaderCircle, RotateCcw, ShieldCheck, Sparkles } from 'lucide-react'
import { JobEditor, ResumeEditor } from '../components/Editors'
import { Alert, Loader } from '../components/Common'
import { PageHeading } from '../components/WorkUI'
import { useDesk, storeReports } from '../services/guest'
import { api, useDemo } from '../services/api'
import type { Job, Saved, Snapshot, Demo } from '../types'

const empty: Job = { role: '', company: '', description: '' }

export default function Analyze() {
  const [params] = useSearchParams()
  const demo = useDemo()
  const sample = params.get('sample') === '1'
  if (sample && demo.isPending) return <Loader text="Opening the sample…" />
  if (sample && demo.error) return <Alert error={demo.error} retry={() => demo.refetch()} />
  return <Editor initial={sample ? demo.data : undefined} />
}

function Editor({ initial }: { initial?: Demo }) {
  const { account, setDraft, guest, memory } = useDesk()
  const [resume, edit] = useState(initial?.resume ?? ''),
    [job, editJob] = useState(initial?.examples[0].job ?? empty)
  const [busy, setBusy] = useState(false),
    [parsing, setParsing] = useState(false)
  const [attempted, attempt] = useState(false)
  const [error, setError] = useState<unknown>()
  const [revision, reset] = useState(0)
  const [sample, isSample] = useState(!!initial)
  const navigate = useNavigate(),
    cache = useQueryClient(),
    demo = useDemo()
  function start(example = false) {
    edit(example ? demo.data!.resume : '')
    editJob(example ? demo.data!.examples[0].job : empty)
    setError(undefined)
    reset((v) => v + 1)
    attempt(false)
    isSample(example)
    setDraft(null)
  }
  const resumeError =
    resume.trim().length < 20 ? 'Add at least 20 characters of resume text.' : undefined
  const jobError =
    job.description.trim().length < 20 ? 'Add at least 20 characters of job description.' : undefined
  async function submit(e: FormEvent) {
    e.preventDefault()
    attempt(true)
    setError(undefined)
    if (busy || parsing || jobError || resumeError) return
    setBusy(true)
    try {
      if (guest) {
        const snapshot = await api<Snapshot>('/guest/analyses', 'POST', { job, resume })
        if (!storeReports([snapshot], memory.generation)) return
        setDraft({ resume, job, analysisId: snapshot.analysis.id })
        navigate('/guest/results/' + snapshot.analysis.id)
        return
      }
      const result = await api<Saved>('/analyses', 'POST', { job, resume })
      setDraft({ resume, job, analysisId: result.id })
      void cache.invalidateQueries({ queryKey: ['account'] })
      cache.setQueryData(['account', 'analysis', result.id], result)
      navigate('/results/' + result.id)
    } catch (err) {
      setError(err)
      setBusy(false)
    }
  }
  return (
    <>
      <PageHeading
        title="New analysis"
        subtitle={
          guest
            ? 'Guest analysis · Compare a resume with a single opportunity.'
            : 'Account analysis · Your report will be available in History.'
        }
      >
        {demo.data && !resume && !job.description && (
          <button
            type="button"
            disabled={busy || parsing}
            className="btn secondary"
            onClick={() => start(true)}
          >
            <FileInput size={17} />
            Use a sample
          </button>
        )}
        <button type="button" disabled={busy || parsing} className="btn ghost" onClick={() => start()}>
          <RotateCcw size={16} />
          Reset
        </button>
      </PageHeading>
      <form className="stack analysis-composer" onSubmit={submit} aria-busy={busy}>
        {(busy || parsing) && (
          <p role="status" className="processing-note">
            <LoaderCircle size={18} className="spin" />
            {parsing
              ? 'Extracting text from your file…'
              : 'Comparing the resume and role. Calculating coverage and similarity…'}
          </p>
        )}
        {sample && (
          <p className="note">
            Fictional demo inputs.{' '}
            {guest
              ? 'Your result stays in this tab.'
              : 'Running this analysis will save the result in your history.'}
          </p>
        )}
        <fieldset disabled={busy} className="content-grid editor-grid">
          <ResumeEditor
            key={revision}
            value={resume}
            onChange={edit}
            busy={parsing}
            setBusy={setParsing}
            error={attempted ? resumeError : undefined}
          />
          <JobEditor job={job} onChange={editJob} error={attempted ? jobError : undefined} />
        </fieldset>
        {!!error && <Alert error={error} />}
        <div className="form-actions">
          <div>
            <ShieldCheck size={19} />{' '}
            <p>
              {guest
                ? 'Your report stays in this tab. Export it before refreshing.'
                : 'We save the report ' +
                  (account?.save_evidence ? 'with short evidence excerpts' : 'without text excerpts') +
                  ' in your history.'}{' '}
              The original file is discarded.
            </p>
          </div>
          <button type="submit" className="btn primary large" disabled={busy || parsing}>
            {busy ? (
              <>
                <LoaderCircle size={18} className="spin" />
                Analyzing match…
              </>
            ) : (
              <>
                <Sparkles size={18} />
                Analyze match
              </>
            )}
          </button>
        </div>
      </form>
    </>
  )
}
