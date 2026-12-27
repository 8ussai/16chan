import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { expect, test, vi } from 'vitest'
import type { ImagePosition, PostImage, Thread } from '../api/client.ts'
import { answerFetch } from '../test/fetch.ts'
import { Post } from './Post.tsx'
import { ReplyForm } from './ReplyForm.tsx'
import { Slider } from './Slider.tsx'
import { ThreadForm } from './ThreadForm.tsx'
import { ThreadRow } from './ThreadRow.tsx'

vi.mock('../image/prepare.ts', () => ({ preparePicture: async (file: File) => file }))

const files = (count: number) => Array.from({ length: count }, (_, index) => new File([], `${index}.jpg`, { type: 'image/jpeg' }))
const images = (count: number): PostImage[] =>
  Array.from({ length: count }, (_, index) => ({ url: `/api/images/${index + 1}`, width: 1200, height: 800 }))

/** Opens the form and adds pictures. The first one gets the id "1". */
async function openForm(form: 'thread' | 'reply', count: number) {
  const onCreated = vi.fn()
  const user = userEvent.setup()
  render(form === 'thread' ? <ThreadForm slug="football" onCreated={onCreated} /> : <ReplyForm threadId={5} onCreated={onCreated} />)
  for (let id = 1; id <= count; id++) answerFetch(201, { id: String(id) })
  await user.upload(screen.getByLabelText(/^اختر صور/), files(count))
  if (count > 0) await vi.waitFor(() => expect(screen.getAllByText('جاهزة')).toHaveLength(count))
  return { user, onCreated, button: screen.getByRole('button', { name: /^انشر/ }) }
}

/** What the last request sent. */
const sent = () => JSON.parse(String(vi.mocked(fetch).mock.lastCall?.[1]?.body))

test('a thread can have a title and only pictures', async () => {
  const { user, button, onCreated } = await openForm('thread', 2)
  await user.type(screen.getByLabelText('العنوان'), 'عنوان')
  expect(screen.queryByRole('radio')).not.toBeInTheDocument()

  answerFetch(201, { id: 7 })
  await user.click(button)
  await vi.waitFor(() => expect(onCreated).toHaveBeenCalledWith({ id: 7 }))
  expect(sent()).toEqual({ title: 'عنوان', body: '', image_ids: ['1', '2'] })
})

test('a thread with pictures still needs a title', async () => {
  const { user, button } = await openForm('thread', 1)
  await user.click(button)
  expect(screen.getByLabelText('العنوان')).toBeInvalid()
  expect(screen.getByLabelText('النص')).toBeValid()
  expect(fetch).toHaveBeenCalledOnce() // only the upload
})

test('the place is chosen when there is text and a picture, then the reply form is empty again', async () => {
  const { user, button, onCreated } = await openForm('reply', 1)
  const text = screen.getByLabelText('اكتب ردًا')
  await user.type(text, 'رد')
  expect(screen.getAllByRole('radio').map((radio) => radio.parentElement?.textContent)).toEqual(['فوق', 'تحت', 'يمين', 'يسار'])
  expect(screen.getByLabelText('فوق')).toBeChecked()
  await user.click(screen.getByLabelText('يسار'))

  answerFetch(201, { id: 9 })
  await user.click(button)
  await vi.waitFor(() => expect(onCreated).toHaveBeenCalledOnce())
  expect(sent()).toEqual({ body: 'رد', image_ids: ['1'], image_position: 'left' })
  expect(text).toHaveValue('')
  expect(screen.queryByAltText('الصورة 1')).not.toBeInTheDocument()
})

test.each([
  { form: 'thread', field: 'الصور (اختيارية)' },
  { form: 'reply', field: 'صورة (اختيارية)' },
] as const)('a blocked picture stops the post until it is removed: $form', async ({ form, field }) => {
  const { user, button } = await openForm(form, 0)
  answerFetch(422, { error: 'image_rejected' })
  await user.upload(screen.getByLabelText(/^اختر صور/), files(1))

  expect(await screen.findByRole('alert')).toHaveTextContent('قد تخالف هذه الصورة القواعد')
  expect(screen.getByText('مرفوضة')).toBeInTheDocument()
  expect(button).toBeDisabled()

  await user.click(screen.getByRole('button', { name: 'احذف الصورة 1' }))
  expect(button).toBeEnabled()
  expect(screen.getByRole('group', { name: field })).toHaveFocus()
})

test('after an error, the text, the pictures and the place stay', async () => {
  const { user, button } = await openForm('reply', 1)
  await user.type(screen.getByLabelText('اكتب ردًا'), 'رد')
  await user.click(screen.getByLabelText('تحت'))
  answerFetch(422, { error: 'rejected', labels: ['insult'] })
  await user.click(button)

  expect(await screen.findByRole('alert')).toHaveTextContent('سبّ وشتم')
  expect(screen.getByLabelText('اكتب ردًا')).toHaveValue('رد')
  expect(screen.getByAltText('الصورة 1')).toBeInTheDocument()
  expect(screen.getByLabelText('تحت')).toBeChecked()
})

/** Sends the form, and returns the order of the pictures. */
async function sentOrder(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText('العنوان'), 'عنوان')
  answerFetch(201, { id: 7 })
  await user.click(screen.getByRole('button', { name: 'انشر الموضوع' }))
  return sent().image_ids
}

test('the arrow keys change the order, and the focus stays on the picture', async () => {
  const { user } = await openForm('thread', 3)
  const first = screen.getByRole('button', { name: 'غيّر مكان الصورة 1 بالأسهم' })
  first.focus()

  await user.keyboard('{ArrowRight}') // it is already the first
  await user.keyboard('{ArrowLeft}{ArrowLeft}')
  expect(first).toHaveFocus()
  expect(first).toHaveAccessibleName('غيّر مكان الصورة 3 بالأسهم')
  expect(screen.getByText('الصورة الآن في المكان 3 من 3.')).toBeInTheDocument()
  await user.keyboard('{ArrowUp}')
  expect(await sentOrder(user)).toEqual(['2', '1', '3'])
})

test.each([
  { name: 'dropped on the last picture', x: 250, end: fireEvent.pointerUp, expected: ['2', '3', '1'] },
  { name: 'dropped outside', x: 900, end: fireEvent.pointerUp, expected: ['1', '2', '3'] },
  { name: 'cancelled by the browser', x: 250, end: fireEvent.pointerCancel, expected: ['1', '2', '3'] },
])('dragging a picture: $name', async ({ x, end, expected }) => {
  const { user } = await openForm('thread', 3)
  // jsdom has no layout: three pictures of 100px next to each other. The dragged one is always under the finger.
  screen.getAllByRole('listitem').forEach((item, index) => {
    item.getBoundingClientRect = () => (index === 0 ? new DOMRect(0, 0, 1000, 100) : new DOMRect(index * 100, 0, 100, 100))
  })
  const grip = screen.getByRole('button', { name: 'غيّر مكان الصورة 1 بالأسهم' })

  fireEvent.pointerDown(grip, { clientX: 10, clientY: 10, button: 0 })
  fireEvent.pointerMove(grip, { clientX: x, clientY: 50 })
  end(grip)
  expect(await sentOrder(user)).toEqual(expected)
})

test('the slider moves with its buttons and the arrow keys', async () => {
  vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(300)
  const scrollTo = vi.spyOn(Element.prototype, 'scrollTo').mockImplementation(function (this: Element, options) {
    this.scrollLeft = (options as ScrollToOptions).left ?? 0
    fireEvent.scroll(this)
  })
  const user = userEvent.setup()
  render(<Slider items={['أ', 'ب', 'ج']} />)
  const next = screen.getByRole('button', { name: 'الصورة التالية' })
  expect(screen.getByText('1 / 3')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'الصورة السابقة' })).toHaveAttribute('aria-disabled', 'true')

  await user.dblClick(next)
  expect(scrollTo).toHaveBeenLastCalledWith({ left: -600 })
  expect(screen.getByText('3 / 3')).toBeInTheDocument()
  expect(next).toHaveAttribute('aria-disabled', 'true')
  await user.click(next)
  expect(scrollTo).toHaveBeenCalledTimes(2)

  await user.keyboard('{ArrowRight}')
  expect(screen.getByText('2 / 3')).toBeInTheDocument()
  await user.keyboard('{ArrowLeft}')
  expect(screen.getByText('3 / 3')).toBeInTheDocument()
})

function showPost(count: number, position: ImagePosition | null, body = 'النص') {
  render(<Post body={body} images={images(count)} position={position} createdAt="2026-12-25T10:00:00Z" now={0} />)
}

test.each([
  ['top', true],
  ['left', true],
  ['bottom', false],
  ['right', false],
] as const)('a phone reads a post in the right order: %s', (position, picturesFirst) => {
  showPost(1, position)
  const picture = screen.getByRole('img')
  const isFirst = Boolean(picture.compareDocumentPosition(screen.getByText('النص')) & Node.DOCUMENT_POSITION_FOLLOWING)
  expect(isFirst).toBe(picturesFirst)
  expect(document.querySelector(`.post-content-${position}`)).toBeInTheDocument()
})

test('one picture has no slider, and opens in full', () => {
  showPost(1, null, '')
  expect(screen.queryByRole('group', { name: 'الصور' })).not.toBeInTheDocument()
  expect(document.querySelector('.post-body')).toBeNull()
  const link = screen.getByRole('link', { name: 'صورة المنشور' })
  expect(link).toHaveAttribute('href', '/api/images/1')
  expect(within(link).getByRole('img')).toHaveAttribute('width', '1200')
})

test('a picture that can not load says so, and the others stay', () => {
  showPost(3, 'top')
  expect(screen.getByRole('group', { name: 'الصور' })).toBeInTheDocument()
  fireEvent.error(screen.getByAltText('الصورة 2 من 3'))
  expect(screen.getByText('الصورة غير متاحة')).toBeInTheDocument()
  expect(screen.getAllByRole('img')).toHaveLength(2)
})

test.each([
  { count: 0, badge: null, words: null },
  { count: 1, badge: null, words: 'صورة واحدة' },
  { count: 7, badge: '+6', words: '7 صور' },
])('the topic list shows the first of $count pictures', ({ count, badge, words }) => {
  const thread: Thread = {
    id: 7,
    topic_slug: 'football',
    title: 'عنوان',
    body: '',
    reply_count: 0,
    created_at: '2026-12-25T10:00:00Z',
    last_activity_at: '2026-12-25T10:00:00Z',
    expires_at: '2026-12-27T10:00:00Z',
    images: images(count),
    image_position: null,
  }
  render(<ThreadRow thread={thread} now={0} />, { wrapper: MemoryRouter })

  const pictures = document.querySelectorAll('img')
  expect(pictures).toHaveLength(Math.min(count, 1))
  if (count > 0) {
    expect(pictures[0]).toHaveAttribute('src', '/api/images/1')
    expect(pictures[0]).toHaveAttribute('loading', 'lazy')
  }
  if (badge) expect(screen.getByText(badge)).toBeInTheDocument()
  else expect(screen.queryByText(/^\+/)).not.toBeInTheDocument()
  if (words) expect(screen.getByText(words)).toBeInTheDocument()
})
