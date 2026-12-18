import { useQuery } from '@tanstack/react-query'
import { api } from './api'

type IdentityService = {
  initialize: (options: {
    client_id: string
    nonce: string
    ux_mode: 'popup'
    auto_select: false
    callback: (response: { credential?: string }) => void
  }) => void
  renderButton: (
    parent: HTMLElement,
    options: {
      type: 'standard'
      theme: 'outline'
      size: 'large'
      text: 'continue_with'
      shape: 'rectangular'
      width: number
      click_listener: () => void
    },
  ) => void
  disableAutoSelect: () => void
}
declare global {
  interface Window {
    google?: { accounts: { id: IdentityService } }
  }
}

let pending: Promise<IdentityService> | undefined
export function loadGoogle() {
  if (window.google?.accounts?.id) return Promise.resolve(window.google.accounts.id)
  if (!pending)
    pending = new Promise<IdentityService>((resolve, reject) => {
      const script = document.createElement('script')
      script.src = 'https://accounts.google.com/gsi/client'
      script.async = true
      const fail = () => {
        window.clearTimeout(timer)
        script.remove()
        pending = undefined
        reject(new Error('Google sign-in could not load. Check your connection or use email.'))
      }
      const timer = window.setTimeout(fail, 12000)
      script.onerror = fail
      script.onload = () => {
        window.clearTimeout(timer)
        if (window.google?.accounts?.id) resolve(window.google.accounts.id)
        else fail()
      }
      document.head.appendChild(script)
    })
  return pending
}

export function useGoogle() {
  return useQuery({
    queryKey: ['google-config'],
    queryFn: () => api<{ enabled: boolean; client_id: string | null }>('/auth/google/config'),
    staleTime: 300000,
  })
}
