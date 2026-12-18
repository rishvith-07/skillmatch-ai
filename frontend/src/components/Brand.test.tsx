import { fireEvent, render, screen } from '@testing-library/react'
import { expect, test, vi } from 'vitest'
import { ThemeButton } from './Brand'

test('appearance persists on this device and system follows the OS', () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }))
  render(<ThemeButton />)
  const picker = screen.getByRole('combobox', { name: 'Appearance' })
  fireEvent.change(picker, { target: { value: 'dark' } })
  expect(localStorage.getItem('skillmatch-theme')).toBe('dark')
  fireEvent.change(picker, { target: { value: 'light' } })
  expect(document.documentElement.dataset.theme).toBe('light')
  fireEvent.change(picker, { target: { value: 'system' } })
  expect(document.documentElement.dataset.theme).toBe('dark')
  expect(localStorage.getItem('skillmatch-theme')).toBe('system')
  vi.unstubAllGlobals()
})
