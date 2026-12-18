import { fireEvent, render, screen } from '@testing-library/react'
import { expect, test } from 'vitest'
import { ThemeButton } from './Brand'

test('theme updates the page and persists on this device', () => {
  render(<ThemeButton />)
  fireEvent.click(screen.getByRole('button', { name: /dark mode/ }))
  expect(localStorage.getItem('skillmatch-theme')).toBe('dark')
  fireEvent.click(screen.getByRole('button', { name: /light mode/ }))
  expect(document.documentElement.dataset.theme).toBe('light')
})
