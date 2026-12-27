import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { expect, test } from 'vitest'
import App from '../App.tsx'
import type { Reply, Thread, Topic } from '../api/client.ts'
import { answerApi } from '../test/fetch.ts'

const football: Topic = { slug: 'football', name: 'كرة القدم', description: 'رياضة' }
const movies: Topic = { slug: 'movies', name: 'الأفلام', description: 'ترفيه' }
const site = {
  '/api/topics': [200, { topics: [football, movies] }],
  '/api/stats': [200, { total_posts: 3 }],
} satisfies Parameters<typeof answerApi>[0]

const HOUR = 3_600_000
const ago = (time: number) => new Date(Date.now() - time).toISOString()

function thread(id: number, changes: Partial<Thread> = {}): Thread {
  return {
    id,
    topic_slug: 'football',
    title: `موضوع ${id}`,
    body: `نص ${id}`,
    reply_count: 3,
    created_at: ago(5 * HOUR),
    last_activity_at: ago(2 * HOUR),
    expires_at: ago(-46.5 * HOUR),
    images: [],
    image_position: null,
    ...changes,
  }
}

function reply(id: number, body: string, age: number, changes: Partial<Reply> = {}): Reply {
  return { id, thread_id: 7, body, created_at: ago(age), images: [], image_position: null, ...changes }
}

function openPage(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  )
}

const page = (number: number) => `/api/topics/football/threads?page=${number}`

test('a topic shows its threads', async () => {
  answerApi({ ...site, [page(1)]: [200, { topic: football, threads: [thread(7)], page: 1, has_more: false }] })
  openPage('/football')

  expect(await screen.findByRole('heading', { level: 1, name: 'كرة القدم' })).toBeInTheDocument()
  expect(await screen.findByRole('link', { name: 'كرة القدم' })).toHaveAttribute('aria-current', 'page')

  const link = screen.getByRole('link', { name: 'موضوع 7' })
  expect(link).toHaveAttribute('href', '/football/7')
  const row = within(screen.getByRole('main')).getByRole('listitem')
  expect(row).toHaveTextContent('نص 7')
  expect(row).toHaveTextContent('3 ردود')
  expect(row).toHaveTextContent('آخر نشاط قبل ساعتين')
  expect(row).toHaveTextContent('يختفي خلال 46 ساعة')
  expect(screen.queryByRole('button', { name: 'عرض المزيد' })).not.toBeInTheDocument()
})

test('load more adds the next page without repeating a thread', async () => {
  answerApi({
    ...site,
    [page(1)]: [200, { topic: football, threads: [thread(3), thread(2)], page: 1, has_more: true }],
    [page(2)]: [200, { topic: football, threads: [thread(2), thread(1)], page: 2, has_more: false }],
  })
  const user = userEvent.setup()
  openPage('/football')

  await user.click(await screen.findByRole('button', { name: 'عرض المزيد' }))
  expect(await screen.findByRole('link', { name: 'موضوع 1' })).toBeInTheDocument()
  expect(screen.getAllByRole('heading', { level: 2 }).map((title) => title.textContent)).toEqual([
    'موضوع 3',
    'موضوع 2',
    'موضوع 1',
  ])
  expect(screen.queryByRole('button', { name: 'عرض المزيد' })).not.toBeInTheDocument()
})

test('when load more fails, the threads stay and it can be tried again', async () => {
  const first = { topic: football, threads: [thread(2)], page: 1, has_more: true }
  answerApi({ ...site, [page(1)]: [200, first] })
  const user = userEvent.setup()
  openPage('/football')

  await user.click(await screen.findByRole('button', { name: 'عرض المزيد' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('تعذر الاتصال')
  expect(screen.getByRole('link', { name: 'موضوع 2' })).toBeInTheDocument()

  answerApi({ ...site, [page(2)]: [200, { topic: football, threads: [thread(1)], page: 2, has_more: false }] })
  await user.click(screen.getByRole('button', { name: 'عرض المزيد' }))
  expect(await screen.findByRole('link', { name: 'موضوع 1' })).toBeInTheDocument()
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
})

test('moving to another topic replaces the threads', async () => {
  answerApi({
    ...site,
    [page(1)]: [200, { topic: football, threads: [thread(1)], page: 1, has_more: false }],
    '/api/topics/movies/threads?page=1': [200, { topic: movies, threads: [], page: 1, has_more: false }],
  })
  const user = userEvent.setup()
  openPage('/football')

  await screen.findByRole('link', { name: 'موضوع 1' })
  await user.click(screen.getByRole('link', { name: 'الأفلام' }))
  expect(await screen.findByRole('heading', { level: 1, name: 'الأفلام' })).toBeInTheDocument()
  expect(screen.getByText('لا توجد مواضيع الآن')).toBeInTheDocument()
  expect(screen.queryByRole('link', { name: 'موضوع 1' })).not.toBeInTheDocument()
})

test('an unknown topic shows a way back home', async () => {
  answerApi({ ...site, '/api/topics/unknown/threads?page=1': [404, { error: 'not_found' }] })
  openPage('/unknown')
  expect(await screen.findByText('هذا القسم غير موجود')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'العودة إلى الصفحة الرئيسية' })).toHaveAttribute('href', '/')
})

test('a thread shows its text and replies', async () => {
  answerApi({
    ...site,
    '/api/threads/7': [
      200,
      {
        thread: thread(7, { body: 'السطر الأول\nالسطر الثاني', reply_count: 2 }),
        replies: [
          reply(20, 'رد أول', 3 * HOUR),
          reply(35, 'رد ثانٍ', 2 * HOUR),
        ],
      },
    ],
  })
  openPage('/football/7')

  expect(await screen.findByRole('heading', { level: 1, name: 'موضوع 7' })).toBeInTheDocument()
  expect(screen.getByText(/السطر الأول/).textContent).toBe('السطر الأول\nالسطر الثاني')
  expect(screen.getByText('قبل 5 ساعات')).toBeInTheDocument()

  const replies = within(screen.getByRole('region', { name: 'ردان' })).getAllByRole('article')
  expect(replies).toHaveLength(2)
  expect(replies[0]).toHaveTextContent('مجهول')
  expect(replies[0]).toHaveTextContent('#1')
  expect(replies[0]).toHaveTextContent('رد أول')
  expect(replies[1]).toHaveTextContent('رد ثانٍ')
  expect(within(screen.getByRole('main')).getByRole('link', { name: 'كرة القدم' })).toHaveAttribute('href', '/football')
})

test('the reply button moves to the reply box', async () => {
  answerApi({ ...site, '/api/threads/7': [200, { thread: thread(7), replies: [] }] })
  const user = userEvent.setup()
  openPage('/football/7')

  await user.click(await screen.findByRole('button', { name: 'أضف ردًا' }))
  expect(screen.getByLabelText('اكتب ردًا')).toHaveFocus()
})

test('HTML written by a visitor is shown as text', async () => {
  const html = '<img src=x onerror="alert(1)"><b>نص</b>'
  answerApi({ ...site, '/api/threads/7': [200, { thread: thread(7, { title: html, body: html }), replies: [] }] })
  openPage('/football/7')

  expect(await screen.findAllByText(html)).toHaveLength(2)
  expect(document.querySelector('img, b')).toBeNull()
})

test.each([
  { name: 'expired or missing', id: '7', answer: [404, { error: 'not_found' }] as [number, unknown] },
  { name: 'broken address', id: 'abc', answer: [400, { error: 'invalid_input', field: 'id' }] as [number, unknown] },
])('explains why a thread does not open: $name', async ({ id, answer }) => {
  answerApi({ ...site, [`/api/threads/${id}`]: answer })
  openPage(`/football/${id}`)

  expect(await screen.findByText('هذا الموضوع اختفى أو غير موجود')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'العودة إلى القسم' })).toHaveAttribute('href', '/football')
  expect(screen.queryByRole('button', { name: 'حاول مرة أخرى' })).not.toBeInTheDocument()
})

test('a server error can be tried again', async () => {
  answerApi({ ...site, '/api/threads/7': [500, { error: 'internal' }] })
  const user = userEvent.setup()
  openPage('/football/7')
  await screen.findByRole('alert')

  answerApi({ ...site, '/api/threads/7': [200, { thread: thread(7), replies: [] }] })
  await user.click(screen.getByRole('button', { name: 'حاول مرة أخرى' }))
  expect(await screen.findByRole('heading', { level: 1, name: 'موضوع 7' })).toBeInTheDocument()
  expect(screen.getByRole('heading', { name: 'لا ردود' })).toBeInTheDocument()
})

test('posting a thread opens it', async () => {
  answerApi({
    ...site,
    [page(1)]: [200, { topic: football, threads: [], page: 1, has_more: false }],
    '/api/topics/football/threads': [201, thread(8)],
    '/api/threads/8': [200, { thread: thread(8), replies: [] }],
  })
  const user = userEvent.setup()
  openPage('/football')

  await user.click(await screen.findByText('موضوع جديد'))
  await user.type(screen.getByLabelText('العنوان'), 'موضوع 8')
  await user.type(screen.getByLabelText('النص'), 'نص 8')
  await user.click(screen.getByRole('button', { name: 'انشر الموضوع' }))

  expect(await screen.findByRole('heading', { level: 1, name: 'موضوع 8' })).toBeInTheDocument()
})

test('a new reply appears under the others', async () => {
  answerApi({
    ...site,
    '/api/threads/7': [
      200,
      { thread: thread(7), replies: [reply(20, 'رد أول', HOUR)] },
    ],
    '/api/threads/7/replies': [201, reply(21, 'رد جديد', 0)],
  })
  const user = userEvent.setup()
  openPage('/football/7')

  await user.type(await screen.findByLabelText('اكتب ردًا'), 'رد جديد')
  await user.click(screen.getByRole('button', { name: 'انشر الرد' }))

  const replies = within(await screen.findByRole('region', { name: 'ردان' })).getAllByRole('article')
  expect(replies[1]).toHaveTextContent('رد جديد')
  expect(replies[1]).toHaveTextContent('#2')
})

test('the tab title follows the page', async () => {
  const thread7 = { thread: thread(7), replies: [] }
  answerApi({
    ...site,
    [page(1)]: [200, { topic: football, threads: [thread(7)], page: 1, has_more: false }],
    '/api/threads/7': [200, thread7],
  })
  const user = userEvent.setup()
  openPage('/football')

  await user.click(await screen.findByRole('link', { name: 'موضوع 7' }))
  await screen.findByRole('heading', { level: 1, name: 'موضوع 7' })
  expect(document.title).toBe('موضوع 7 - 16تشان')

  await user.click(within(screen.getByRole('main')).getByRole('link', { name: 'كرة القدم' }))
  await screen.findByRole('heading', { level: 1, name: 'كرة القدم' })
  expect(document.title).toBe('كرة القدم - 16تشان')

  await user.click(screen.getByRole('link', { name: /الصفحة الرئيسية/ }))
  expect(document.title).toBe('16تشان')
})

test('an unknown address shows the 404 page', () => {
  answerApi(site)
  openPage('/football/7/more')

  expect(screen.getByRole('heading', { level: 1, name: 'هذه الصفحة غير موجودة' })).toBeInTheDocument()
  expect(document.title).toBe('هذه الصفحة غير موجودة - 16تشان')
  expect(within(screen.getByRole('main')).getByRole('link')).toHaveAttribute('href', '/')
})
