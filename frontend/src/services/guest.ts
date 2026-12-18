import { useSyncExternalStore } from 'react'
import { useMatch, useOutletContext } from 'react-router-dom'
import type { Account, Job, Snapshot } from '../types'
import type { Draft } from './workspace'

type Guest = {
  reports: Snapshot[]
  comparison?: { resume: string; jobs: Job[] }
  draft: Draft | null
  pending?: string
  recipient?: string
  deadline?: number
  generation: number
}

// Document state lives only in this JS realm. Never serialize it to history,
// localStorage, sessionStorage, query persistence or the session channel.
let state: Guest = { reports: [], draft: null, generation: 0 }
let timer: number | undefined
const listeners = new Set<() => void>()
function publish(changes: Partial<Guest>) {
  state = { ...state, ...changes }
  listeners.forEach((callback) => callback())
}
function subscribe(callback: () => void) {
  listeners.add(callback)
  return () => {
    listeners.delete(callback)
  }
}
export function useGuest() {
  return useSyncExternalStore(subscribe, () => state)
}
export function clearGuest() {
  window.clearTimeout(timer)
  publish({
    reports: [],
    comparison: undefined,
    draft: null,
    pending: undefined,
    recipient: undefined,
    deadline: undefined,
    generation: state.generation + 1,
  })
}
export function checkExpiry() {
  if (state.deadline && Date.now() >= state.deadline) clearGuest()
}
export function startGuest() {
  checkExpiry()
  if (!state.deadline) {
    const duration = 3600000
    publish({ deadline: Date.now() + duration })
    timer = window.setTimeout(clearGuest, duration)
  }
}
export function guestDraft(draft: Draft | null) {
  publish({ draft })
}
export function storeReports(reports: Snapshot[], generation: number, comparison?: Guest['comparison']) {
  checkExpiry()
  if (state.generation !== generation || !state.deadline) return false
  publish({ reports, comparison, pending: undefined, recipient: undefined })
  return true
}
export function selectForSave(id: string) {
  publish({ pending: id, recipient: undefined })
}
export function onSignIn(account: Account, destination: string) {
  checkExpiry()
  const report = state.reports.find((row) => row.analysis.id === state.pending)
  if (destination === '/save-guest' && report)
    publish({ reports: [report], comparison: undefined, draft: null, recipient: account.id })
  else clearGuest()
}
export function useGuestRoute() {
  return !!useMatch('/guest/*')
}
export function useDesk() {
  const values = useOutletContext<{
    account: Account | null
    draft: Draft | null
    setDraft: (draft: Draft | null) => void
  }>()
  const guest = useGuestRoute()
  const memory = useGuest()
  return { ...values, guest, memory, base: guest ? '/guest' : '' }
}
