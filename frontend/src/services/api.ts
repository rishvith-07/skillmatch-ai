import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import type { Account, Benchmark, Demo, Saved, HistoryData, Snapshot } from '../types'

// Exchange session changes between tabs without transmitting account or document data.
export const sessionChannel =
  typeof window.BroadcastChannel === 'function' ? new BroadcastChannel('skillmatch-session') : null

export class RequestError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

async function request(path: string, method: string, body?: unknown) {
  const upload = body instanceof FormData
  const headers = new Headers()
  if (method !== 'GET') headers.set('X-SkillMatch', '1')
  if (body !== undefined && !upload) headers.set('Content-Type', 'application/json')
  let response: Response
  try {
    response = await fetch('/api' + path, {
      method,
      credentials: 'same-origin',
      headers,
      body: upload ? body : body === undefined ? undefined : JSON.stringify(body),
    })
  } catch {
    throw new RequestError(0, 'Could not reach SkillMatch. Check your connection and try again.')
  }
  if (!response.ok) {
    if (response.status === 401 && !path.startsWith('/auth/'))
      window.dispatchEvent(new Event('session-expired'))
    const payload = await response.json().catch(() => null)
    const fallback =
      response.status === 413
        ? 'The upload is too large. Choose a file up to 5 MB.'
        : 'The server could not complete this request. Try again.'
    throw new RequestError(
      response.status,
      typeof payload?.detail === 'string' ? payload.detail : fallback,
    )
  }
  return response
}

export async function api<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const response = await request(path, method, body)
  if (response.status === 204) return undefined as T
  const data = await response.json().catch(() => {
    throw new RequestError(502, 'Could not load this page. Check that the API is running.')
  })
  return data as T
}

export async function exportReport(id: string, snapshot?: Snapshot) {
  const response = snapshot
    ? await request('/guest/report', 'POST', snapshot)
    : await request('/analyses/' + encodeURIComponent(id) + '/report', 'GET')
  if (!response.headers.get('Content-Type')?.startsWith('application/pdf'))
    throw new Error('Could not create your report.')
  const url = URL.createObjectURL(await response.blob())
  const a = document.createElement('a')
  a.href = url
  a.download = 'skillmatch-' + id.slice(0, 8) + '.pdf'
  document.body.append(a)
  a.click()
  a.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 15000)
}

export function message(error: unknown) {
  return error instanceof Error ? error.message : 'Something went wrong. Please try again.'
}

export function useSession() {
  return useQuery({
    queryKey: ['session'],
    queryFn: () => api<Account | null>('/auth/session'),
    staleTime: 60_000,
    refetchOnWindowFocus: 'always',
  })
}
export function useLogout() {
  const client = useQueryClient()
  const navigate = useNavigate()
  return async () => {
    await api('/auth/logout', 'POST', {})
    window.google?.accounts?.id?.disableAutoSelect?.()
    sessionChannel?.postMessage('logout')
    client.clear()
    client.setQueryData(['session'], null)
    navigate('/login', { replace: true })
  }
}
export function useDemo() {
  return useQuery({ queryKey: ['demo'], queryFn: () => api<Demo>('/demo'), staleTime: Infinity })
}
export function useBenchmark() {
  return useQuery({
    queryKey: ['benchmark'],
    queryFn: () => api<Benchmark>('/models'),
    staleTime: Infinity,
  })
}
export function useRecent(limit = 50) {
  return useQuery({
    queryKey: ['account', 'history', 'recent', limit],
    queryFn: () => api<HistoryData>('/analyses?limit=' + limit),
  })
}
export function useAnalysis(id?: string) {
  return useQuery({
    queryKey: ['account', 'analysis', id],
    queryFn: () => api<Saved>('/analyses/' + encodeURIComponent(id!)),
    enabled: !!id,
  })
}
export const percent = (value: number | null | undefined, digits = 0) =>
  value == null ? 'N/A' : Number(value.toFixed(digits)) + '%'
export const displayDate = (value: number) =>
  new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', year: 'numeric' }).format(value)
