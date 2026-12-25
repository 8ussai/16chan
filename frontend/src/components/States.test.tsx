import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test, vi } from 'vitest'
import { EmptyState, ErrorState, Loading } from './States.tsx'

test('Loading tells screen readers that the page is loading', () => {
  render(<Loading />)
  expect(screen.getByRole('status')).toHaveTextContent('جارٍ التحميل')
})

test('EmptyState shows its title and content', () => {
  render(
    <EmptyState title="لا توجد مواضيع">
      <p>كن أول من يكتب</p>
    </EmptyState>,
  )
  expect(screen.getByRole('heading', { name: 'لا توجد مواضيع' })).toBeInTheDocument()
  expect(screen.getByText('كن أول من يكتب')).toBeInTheDocument()
})

test('ErrorState shows the message and retries with the keyboard', async () => {
  const user = userEvent.setup()
  const onRetry = vi.fn()
  render(<ErrorState message="تعذر الاتصال" onRetry={onRetry} />)

  expect(screen.getByRole('alert')).toHaveTextContent('تعذر الاتصال')
  await user.tab()
  await user.keyboard('{Enter}')
  expect(onRetry).toHaveBeenCalledOnce()
})

test('ErrorState has no button when there is nothing to retry', () => {
  render(<ErrorState message="تعذر الاتصال" />)
  expect(screen.queryByRole('button')).not.toBeInTheDocument()
})
