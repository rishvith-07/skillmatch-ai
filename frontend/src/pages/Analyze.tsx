import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { FileInput, LoaderCircle, RotateCcw, ShieldCheck, Sparkles } from 'lucide-react'
import { JobEditor, ResumeEditor } from '../components/Editors'
import { Alert } from '../components/Common'
import { PageHeading } from '../components/WorkUI'
import { useDesk, storeReports } from '../services/guest'
import { api, useDemo } from '../services/api'
import type { Job, Saved, Snapshot } from '../types'

const empty: Job = { role: '', company: '', description: '' }

export default function Analyze() {
  const { account, setDraft, guest, memory } = useDesk()
  const [resume, edit] = useState(''),
    [job, editJob] = useState(empty)
  const [busy, setBusy] = useState(false),
    [parsing, setParsing] = useState(false)
  const [attempted, attempt] = useState(false)
  const [error, setError] = useState<unknown>()
  const [revision, reset] = useState(0)
  const [sample, isSample] = useState(false)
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
      <PageHeading title="New analysis" subtitle="Compare your resume with a single opportunity.">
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
      <form className="stack" onSubmit={submit}>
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
