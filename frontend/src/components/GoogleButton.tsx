import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { api, message } from '../services/api'
import { loadGoogle, useGoogle } from '../services/google'
import type { Account } from '../types'

type Props = {
  onSuccess: (account: Account) => void
  linkPassword?: string
  quiet?: boolean
  onBusy?: (value: boolean) => void
}

function Provider({ client, onSuccess, linkPassword, onBusy }: Props & { client: string }) {
  const mount = useRef<HTMLDivElement>(null)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [status, setStatus] = useState<'loading' | 'ready' | 'opened' | 'verifying'>('loading')
  const linking = linkPassword !== undefined
  const success = useEffectEvent(onSuccess)
  const password = useEffectEvent(() => linkPassword)
  const busy = useEffectEvent((value: boolean) => onBusy?.(value))
  useEffect(() => {
    const parent = mount.current!
    let active = true
    let verifying = false
    let renderTimer: number | undefined
    const action = linking ? 'link' : 'signin'
    const fail = (reason: unknown) => {
      if (!active) return
      active = false
      parent.replaceChildren()
      busy(false)
      setError(message(reason))
    }
    async function start() {
      const gis = await loadGoogle()
      if (!active) return
      const { nonce } = await api<{ nonce: string }>('/auth/google/challenge', 'POST', { action })
      if (!active) return
      gis.initialize({
        client_id: client,
        nonce,
        ux_mode: 'popup',
        auto_select: false,
        callback: ({ credential }) => {
          if (!active || verifying) return
          if (!credential) {
            fail(new Error('Google sign-in was cancelled.'))
            return
          }
          verifying = true
          busy(true)
          setStatus('verifying')
          void api<Account>('/auth/google/' + action, 'POST', {
            credential,
            nonce,
            current_password: password(),
          })
            .then((account) => {
              if (active) {
                busy(false)
                success(account)
              }
            })
            .catch(fail)
        },
      })
      gis.renderButton(parent, {
        type: 'standard',
        theme: 'outline',
        size: 'large',
        text: 'continue_with',
        shape: 'rectangular',
        width: Math.min(400, Math.max(200, Math.floor(parent.getBoundingClientRect().width))),
        click_listener: () => {
          if (active) setStatus('opened')
        },
      })
      // GIS may return a zero-height frame on an unregistered origin.
      renderTimer = window.setTimeout(() => {
        // A rejected GIS frame may be collapsed inside a 40px placeholder.
        const control = parent.querySelector('iframe') ?? parent.querySelector('button, [role="button"]')
        if (active && !verifying && (!control || control.getBoundingClientRect().height < 20)) {
          fail(
            new Error(
              window.location.hostname === '127.0.0.1'
                ? 'Google couldn’t display its button here. Open localhost on this port or use email.'
                : 'Google couldn’t display its button. Check the site origin or use email.',
            ),
          )
        }
      }, 8000)
      setStatus('ready')
    }
    void start().catch(fail)
    const expiry = window.setTimeout(() => {
      if (!verifying) fail(new Error('Google sign-in timed out. Start again when ready.'))
    }, 600000)
    return () => {
      active = false
      parent.replaceChildren()
      window.clearTimeout(expiry)
      window.clearTimeout(renderTimer)
    }
  }, [client, attempt, linking])
  function retry() {
    setStatus('loading')
    setError('')
    setAttempt((value) => value + 1)
  }
  return (
    <div className="google-auth">
      <div ref={mount} className="google-target" hidden={!!error || status === 'verifying'} />
      {error ? (
        <div role="alert">
          {error}{' '}
          {window.location.hostname === '127.0.0.1' && (
            <a
              className="link"
              href={'http://localhost:' + window.location.port + '/login'}
              target="_blank"
              rel="noopener noreferrer"
            >
              Open localhost
            </a>
          )}{' '}
          <button type="button" className="link" onClick={retry}>
            Try Google again
          </button>
        </div>
      ) : status === 'loading' ? (
        <span role="status">Loading Google sign-in…</span>
      ) : status === 'verifying' ? (
        <span role="status">Verifying your Google account…</span>
      ) : status === 'opened' ? (
        <p role="status">
          Finish in the Google window or{' '}
          <button type="button" className="link" onClick={retry}>
            cancel sign-in
          </button>
          .
        </p>
      ) : null}
    </div>
  )
}

export function GoogleButton(props: Props) {
  const config = useGoogle()
  if (!config.data?.enabled || !config.data.client_id) {
    if (props.quiet || config.isPending) return null
    return (
      <p className="google-unavailable">
        {config.isError
          ? 'Google sign-in is temporarily unavailable.'
          : 'Google sign-in isn’t configured on this site.'}
      </p>
    )
  }
  return <Provider {...props} client={config.data.client_id} />
}
