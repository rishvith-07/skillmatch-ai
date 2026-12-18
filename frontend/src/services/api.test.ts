import { expect, test, vi, afterEach } from 'vitest'
import { api, percent } from './api'

afterEach(() => {
  vi.unstubAllGlobals()
})
test('zero similarity stays distinct from unavailable similarity', () => {
  expect(percent(0)).toBe('0%')
  expect(percent(null)).toBe('N/A')
  expect(percent(91.24, 1)).toBe('91.2%')
})
test('multipart upload preserves browser-generated boundaries', async () => {
  const fetch = vi.fn().mockResolvedValue(Response.json({ text: 'A resume' }))
  vi.stubGlobal('fetch', fetch)
  const form = new FormData()
  form.set('file', new File(['A resume'], 'resume.txt'))
  await api('/parse', 'POST', form)
  expect(fetch.mock.calls[0][1].headers.has('Content-Type')).toBe(false)
  expect(fetch.mock.calls[0][1].body).toBe(form)
})
