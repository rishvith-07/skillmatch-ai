import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, expect, test, vi } from 'vitest'
import { GoogleButton } from './GoogleButton'

function setup(enabled = true) {
  const client = new QueryClient()
  client.setQueryData(['google-config'], { enabled, client_id: enabled ? 'test-client' : null })
  const fetch = vi
    .fn()
    .mockImplementation(async (path: string) =>
      Response.json(
        path.endsWith('challenge') ? { nonce: 'challenge-nonce' } : { id: 'verified-account' },
      ),
    )
  vi.stubGlobal('fetch', fetch)
  const onSuccess = vi.fn()
  let receive: (value: { credential?: string }) => void = () => {}
  window.google = {
    accounts: {
      id: {
        initialize(options) {
          receive = options.callback
        },
        renderButton(parent, options) {
          const button = document.createElement('button')
          button.onclick = options.click_listener
          button.textContent = 'Controlled provider'
          parent.appendChild(button)
        },
        disableAutoSelect: vi.fn(),
      },
    },
  }
  render(
    <QueryClientProvider client={client}>
      <GoogleButton onSuccess={onSuccess} />
    </QueryClientProvider>,
  )
  return { getCallback: () => receive, onSuccess, fetch }
}

afterEach(() => {
  cleanup()
  delete window.google
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

test('no client ID means no provider request or pretend sign-in action', () => {
  const { fetch } = setup(false)
  expect(screen.getByText(/isn’t configured/)).toBeTruthy()
  expect(screen.queryByRole('button')).toBeNull()
  expect(fetch).not.toHaveBeenCalled()
})

test('cancel drops late callbacks and a new attempt waits for server verification', async () => {
  const { getCallback, fetch, onSuccess } = setup()
  fireEvent.click(await screen.findByText('Controlled provider'))
  const previous = getCallback()
  fireEvent.click(screen.getByText('cancel sign-in'))
  await waitFor(() => expect(getCallback()).not.toBe(previous))
  act(() => previous({ credential: 'obsolete' }))
  expect(fetch).toHaveBeenCalledTimes(2)
  expect(onSuccess).not.toHaveBeenCalled()
  act(() => getCallback()({ credential: 'test-only' }))
  await waitFor(() => expect(onSuccess).toHaveBeenCalledWith({ id: 'verified-account' }))
  expect(fetch.mock.calls[2][0]).toBe('/api/auth/google/signin')
  expect(JSON.parse(fetch.mock.calls[2][1].body)).toEqual({
    nonce: 'challenge-nonce',
    credential: 'test-only',
  })
})

test('a dismissed provider does not create a session', async () => {
  const { getCallback, onSuccess } = setup()
  await screen.findByText('Controlled provider')
  act(() => getCallback()({}))
  expect(await screen.findByRole('alert')).toBeTruthy()
  expect(onSuccess).not.toHaveBeenCalled()
})

test('a collapsed provider iframe shows recovery even inside a full-height container', async () => {
  vi.useFakeTimers()
  const { onSuccess } = setup()
  await act(async () => {
    await vi.advanceTimersByTimeAsync(50)
  })
  const mount = document.querySelector('.google-target')!
  const full = new DOMRect(0, 0, 320, 40)
  vi.spyOn(mount, 'getBoundingClientRect').mockReturnValue(full)
  mount.replaceChildren(document.createElement('iframe'))
  await act(async () => {
    await vi.advanceTimersByTimeAsync(8000)
  })
  expect(screen.getByRole('alert').textContent).toContain('couldn’t display')
  expect(screen.getByRole('button', { name: 'Try Google again' })).toBeTruthy()
  expect(onSuccess).not.toHaveBeenCalled()
})
