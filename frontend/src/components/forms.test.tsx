import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test, vi } from 'vitest'
import { answerFetch, breakFetch } from '../test/fetch.ts'
import { ReplyForm } from './ReplyForm.tsx'
import { ThreadForm } from './ThreadForm.tsx'

function openThreadForm() {
  const onCreated = vi.fn()
  render(<ThreadForm slug="football" onCreated={onCreated} />)
  return {
    onCreated,
    user: userEvent.setup(),
    title: screen.getByLabelText('العنوان'),
    body: screen.getByLabelText('النص'),
    button: screen.getByRole('button', { name: 'انشر الموضوع' }),
  }
}

function openReplyForm() {
  const onCreated = vi.fn()
  render(<ReplyForm threadId={5} onCreated={onCreated} />)
  return {
    onCreated,
    user: userEvent.setup(),
    body: screen.getByLabelText('اكتب ردًا'),
    button: screen.getByRole('button', { name: 'انشر الرد' }),
  }
}

const sentBody = (fetch: ReturnType<typeof answerFetch>) => JSON.parse(String(fetch.mock.calls[0][1]?.body))

test('sends a new thread without the spaces around it', async () => {
  const fetch = answerFetch(201, { id: 7 })
  const { user, title, body, button, onCreated } = openThreadForm()

  await user.type(title, ' مباراة اليوم ')
  await user.type(body, 'من سيفوز؟{Enter}')
  await user.click(button)

  await vi.waitFor(() => expect(onCreated).toHaveBeenCalledWith({ id: 7 }))
  expect(sentBody(fetch)).toEqual({ title: 'مباراة اليوم', body: 'من سيفوز؟' })
})

test('counts the characters', async () => {
  const { user, title } = openThreadForm()
  expect(screen.getByText('0 / 100')).toBeInTheDocument()
  expect(screen.getByText('0 / 2,000')).toBeInTheDocument()

  await user.type(title, 'مرحبا 😀')
  expect(screen.getByText('7 / 100')).toBeInTheDocument()
  expect(title).toHaveAccessibleDescription('7 / 100')
})

test('checks both fields before sending anything', async () => {
  const fetch = answerFetch(201, {})
  const { user, title, body, button } = openThreadForm()

  await user.type(body, '123')
  await user.click(button)

  expect(title).toHaveAccessibleDescription(/هذا الحقل فارغ/)
  expect(body).toHaveAccessibleDescription(/اكتب نصًا بالعربية/)
  expect(fetch).not.toHaveBeenCalled()
})

test('refuses a title over the limit, but does not cut it', async () => {
  const fetch = answerFetch(201, {})
  const { user, title, body, button } = openThreadForm()

  await user.click(title)
  await user.paste('ا'.repeat(101))
  await user.type(body, 'نص')
  await user.click(button)

  expect(title).toHaveValue('ا'.repeat(101))
  expect(title).toHaveAccessibleDescription(/أطول من المسموح/)
  expect(fetch).not.toHaveBeenCalled()
})

test('shows a server error on the field it belongs to', async () => {
  answerFetch(400, { error: 'not_arabic', field: 'title' })
  const { user, title, body, button } = openThreadForm()

  await user.type(title, 'عنوان')
  await user.type(body, 'نص')
  await user.click(button)

  expect(await screen.findByRole('alert')).toHaveTextContent('اكتب نصًا بالعربية')
  expect(title).toBeInvalid()
  expect(body).toBeValid()
})

test.each([
  { name: 'rejected', status: 422, answer: { error: 'rejected', labels: ['insult'] }, message: 'سبّ وشتم' },
  { name: 'too fast', status: 429, answer: { error: 'rate_limited' }, message: 'حاول بعد 30 ثانية' },
  { name: 'moderation down', status: 503, answer: { error: 'moderation_unavailable' }, message: 'فحص النصوص والصور متوقف' },
  { name: 'thread expired', status: 404, answer: { error: 'not_found' }, message: 'اختفى الموضوع' },
  { name: 'server problem', status: 500, answer: { error: 'internal' }, message: 'مشكلة في الخادم' },
])('keeps the text after an error: $name', async ({ status, answer, message }) => {
  answerFetch(status, answer, { 'Retry-After': '30' })
  const reply = openReplyForm()

  await reply.user.type(reply.body, 'رد مهم')
  await reply.user.click(reply.button)

  expect(await screen.findByRole('alert')).toHaveTextContent(message)
  expect(reply.body).toHaveValue('رد مهم')
  expect(reply.button).toBeEnabled()
  expect(reply.onCreated).not.toHaveBeenCalled()
})

test('can send again after the connection was lost', async () => {
  breakFetch()
  const { user, title, body, button, onCreated } = openThreadForm()
  await user.type(title, 'عنوان')
  await user.type(body, 'نص')
  await user.click(button)
  expect(await screen.findByRole('alert')).toHaveTextContent('تعذر الاتصال')
  expect(title).toHaveValue('عنوان')
  expect(body).toHaveValue('نص')

  answerFetch(201, { id: 7 })
  await user.click(button)
  await vi.waitFor(() => expect(onCreated).toHaveBeenCalledOnce())
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
})

test('a double click sends one reply, then empties the form', async () => {
  let finish: (response: Response) => void = () => {}
  const fetch = vi
    .spyOn(globalThis, 'fetch')
    .mockImplementation(() => new Promise<Response>((resolve) => (finish = resolve)))
  const { user, body, button, onCreated } = openReplyForm()

  await user.type(body, 'رد')
  await user.dblClick(button)
  expect(fetch).toHaveBeenCalledOnce()
  expect(button).toBeDisabled()
  expect(button).toHaveTextContent('جارٍ الفحص والنشر')

  finish(new Response(JSON.stringify({ id: 9 }), { status: 201 }))
  await vi.waitFor(() => expect(onCreated).toHaveBeenCalledWith({ id: 9 }))
  expect(body).toHaveValue('')
  expect(button).toBeEnabled()
})
