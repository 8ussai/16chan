import { render, screen } from '@testing-library/react'
import { expect, test } from 'vitest'
import { Card } from './Card.tsx'

test('shows its content and keeps extra classes', () => {
  render(<Card className="thread">مرحبا</Card>)
  const card = screen.getByRole('article')
  expect(card).toHaveTextContent('مرحبا')
  expect(card).toHaveClass('card', 'thread')
})
