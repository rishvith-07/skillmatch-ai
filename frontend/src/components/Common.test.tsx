import { render, screen } from '@testing-library/react'
import { expect, test } from 'vitest'
import { ScoreRing } from './Common'

test('score near a threshold keeps the report precision in text and accessible name', () => {
  const { rerender } = render(<ScoreRing score={74.9} label="Compatibility" />)
  const ring = screen.getByRole('img', { name: 'Compatibility 74.9%' })
  expect(ring.textContent).toContain('74.9%')
  rerender(<ScoreRing score={100} />)
  expect(screen.getByRole('img', { name: 'Match score 100%' }).textContent).toContain('100%')
})
