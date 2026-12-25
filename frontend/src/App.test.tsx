import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { expect, test } from 'vitest'
import App from './App.tsx'

test('shows the home page inside the layout', () => {
  render(<App />, { wrapper: MemoryRouter })

  const main = screen.getByRole('main')
  expect(main).toContainElement(screen.getByRole('heading', { level: 1 }))
  expect(screen.getByRole('link', { name: /الصفحة الرئيسية/ })).toHaveAttribute('href', '/')
})

test('the first Tab reaches the skip link, the second reaches the logo', async () => {
  const user = userEvent.setup()
  render(<App />, { wrapper: MemoryRouter })

  await user.tab()
  expect(screen.getByRole('link', { name: 'انتقل إلى المحتوى' })).toHaveFocus()
  await user.tab()
  expect(screen.getByRole('link', { name: /الصفحة الرئيسية/ })).toHaveFocus()
})
