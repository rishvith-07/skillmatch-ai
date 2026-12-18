import { useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { Alert, Loader } from '../components/Common'
import { Brand } from '../components/Brand'
import { api, useSession } from '../services/api'
import { clearGuest, useGuest } from '../services/guest'
import type { Saved } from '../types'
import '../styles/guest.css'

export default function SaveGuest() {
  const session = useSession(),
    memory = useGuest(),
    navigate = useNavigate(),
    cache = useQueryClient()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>()
  const account = session.data
  const snapshot = memory.reports.find((row) => row.analysis.id === memory.pending)
  if (session.isPending || (busy && !snapshot)) return <Loader />
  if (!account || !snapshot || memory.recipient !== account.id)
    return <Navigate to={account ? '/dashboard' : '/login'} replace />
  async function save() {
    setBusy(true)
    try {
      const result = await api<Saved>('/guest/save', 'POST', {
        ...snapshot,
        account_id: account!.id,
        confirm: true,
      })
      void cache.invalidateQueries({ queryKey: ['account'] })
      cache.setQueryData(['account', 'analysis', result.id], result)
      navigate('/results/' + result.id, { replace: true })
      clearGuest()
    } catch (e) {
      setError(e)
      setBusy(false)
    }
  }
  return (
    <main className="guest-save panel stack">
      <Brand />
      <h1>Save this analysis to your account?</h1>
      <p>
        Save <strong>{snapshot.analysis.role}</strong> to <strong>{account.email}</strong>{' '}
        {account.save_evidence ? 'with short evidence excerpts' : 'without text excerpts'}. Your full
        resume and job description won’t be saved.
      </p>
      <p className="muted">Choosing either option clears this tab’s guest results.</p>
      {!!error && <Alert error={error} />}
      <button className="btn primary" onClick={save} disabled={busy}>
        {busy ? 'Saving…' : 'Save analysis'}
      </button>
      <button
        className="btn secondary"
        disabled={busy}
        onClick={() => {
          navigate('/dashboard', { replace: true })
          clearGuest()
        }}
      >
        Continue without saving
      </button>
    </main>
  )
}
