import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test, vi } from 'vitest'
import { Button } from './Button.tsx'

test('works with the keyboard: Tab, Enter and Space', async () => {
  const user = userEvent.setup()
  const onClick = vi.fn()
  render(<Button onClick={onClick}>نشر</Button>)

  await user.tab()
  expect(screen.getByRole('button', { name: 'نشر' })).toHaveFocus()
  await user.keyboard('{Enter}')
  await user.keyboard(' ')
  expect(onClick).toHaveBeenCalledTimes(2)
})

test('does nothing when disabled', async () => {
  const user = userEvent.setup()
  const onClick = vi.fn()
  render(
    <Button onClick={onClick} disabled>
      نشر
    </Button>,
  )

  await user.click(screen.getByRole('button', { name: 'نشر' }))
  expect(onClick).not.toHaveBeenCalled()
})

test('does not submit a form unless asked to', () => {
  render(<Button>إلغاء</Button>)
  expect(screen.getByRole('button')).toHaveAttribute('type', 'button')
})
