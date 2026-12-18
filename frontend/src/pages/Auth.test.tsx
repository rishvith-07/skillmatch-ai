import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, expect, test, vi } from 'vitest'
import Auth from './Auth'

function setup(signup = false) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } })
  client.setQueryData(['session'], null)
  client.setQueryData(['google-config'], { enabled: false, client_id: null })
  client.setQueryData(['demo'], { resume: '', examples: [] })
  const user = userEvent.setup()
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/auth']}>
        <Routes>
          <Route path="/auth" element={<Auth signup={signup} />} />
          <Route path="/dashboard" element={<h1>Protected home</h1>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
  return { user, client }
}
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

test('registration validates name, email and confirming password before sending', async () => {
  const fetch = vi.fn()
  vi.stubGlobal('fetch', fetch)
  const { user } = setup(true)
  await user.type(screen.getByLabelText('Password'), 'too-short')
  await user.type(screen.getByLabelText('Confirm password'), 'unmatched')
  await user.click(screen.getByRole('button', { name: 'Create account' }))
  expect(await screen.findByText('The passwords don’t match.')).toBeTruthy()
  expect(screen.getByText('Enter a valid email address.')).toBeTruthy()
  expect(screen.getByText('Enter at least two characters.')).toBeTruthy()
  expect(fetch).not.toHaveBeenCalled()
})

test('login offers password visibility and a server error', async () => {
  const fetch = vi
    .fn()
    .mockResolvedValue(Response.json({ detail: 'Invalid credentials.' }, { status: 401 }))
  vi.stubGlobal('fetch', fetch)
  const { user } = setup()
  const password = screen.getByLabelText('Password') as HTMLInputElement
  await user.click(screen.getByRole('button', { name: 'Show password' }))
  expect(password.type).toBe('text')
  await user.type(screen.getByLabelText('Email'), 'may@example.com')
  await user.type(password, 'fictional-test-key')
  await user.click(screen.getByRole('button', { name: 'Log in' }))
  expect(await screen.findByRole('alert')).toBeTruthy()
  expect(screen.getByText('Invalid credentials.')).toBeTruthy()
  expect(fetch.mock.calls[0][1].headers.get('X-SkillMatch')).toBe('1')
})

test('a successful login populates the session and redirects', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ name: 'May', id: 'fixture' })))
  const { user, client } = setup()
  await user.type(screen.getByLabelText('Email'), 'may@example.com')
  await user.type(screen.getByLabelText('Password'), 'fictional-test-key')
  await user.click(screen.getByRole('button', { name: 'Log in' }))
  expect(await screen.findByText('Protected home')).toBeTruthy()
  expect(client.getQueryData(['session'])).toEqual({ name: 'May', id: 'fixture' })
})
