import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { expect, test } from 'vitest'
import App from './App.tsx'
import { answerFetch, breakFetch } from './test/fetch.ts'

const topics = [
  { slug: 'football', name: 'كرة القدم', description: 'رياضة' },
  { slug: 'movies', name: 'الأفلام', description: 'ترفيه' },
]

function openPage(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  )
}

test('the first Tab reaches the skip link, the second reaches the logo', async () => {
  answerFetch(200, { topics })
  const user = userEvent.setup()
  openPage('/')

  await user.tab()
  expect(screen.getByRole('link', { name: 'انتقل إلى المحتوى' })).toHaveFocus()
  await user.tab()
  expect(screen.getByRole('link', { name: /الصفحة الرئيسية/ })).toHaveFocus()
})

test('home shows the introduction, topics, timeline and thanks', async () => {
  answerFetch(200, { topics })
  openPage('/')

  expect(screen.getByRole('status')).toHaveTextContent('جارٍ تحميل الأقسام')
  expect(await screen.findByRole('link', { name: /كرة القدم/ })).toHaveAttribute('href', '/football')
  expect(screen.getByRole('link', { name: /الأفلام/ })).toHaveAttribute('href', '/movies')

  expect(screen.getByRole('main')).toContainElement(screen.getByRole('heading', { level: 1 }))
  const timeline = within(screen.getByRole('region', { name: 'من أين جاءت الفكرة؟' }))
  expect(timeline.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent)).toEqual([
    '2channel',
    '2chan',
    '4chan',
    '8chan',
    '16chan',
  ])
  expect(screen.getByRole('region', { name: 'شكرًا على الإلهام' })).toBeInTheDocument()
})

test('home shows an error, then loads the topics after retrying', async () => {
  breakFetch()
  const user = userEvent.setup()
  openPage('/')

  expect(await screen.findByRole('alert')).toHaveTextContent('تعذر الاتصال')

  answerFetch(200, { topics })
  await user.click(screen.getByRole('button', { name: 'حاول مرة أخرى' }))
  expect(await screen.findByRole('link', { name: /كرة القدم/ })).toBeInTheDocument()
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
})

test('home says so when there are no topics', async () => {
  answerFetch(200, { topics: [] })
  openPage('/')
  expect(await screen.findByText('لا توجد أقسام بعد')).toBeInTheDocument()
})

test('a topic page shows the name of its topic', async () => {
  answerFetch(200, { topics })
  openPage('/movies')
  expect(await screen.findByRole('heading', { level: 1, name: 'الأفلام' })).toBeInTheDocument()
})

test('an unknown topic shows a way back home', async () => {
  answerFetch(200, { topics })
  openPage('/unknown')
  expect(await screen.findByText('هذا القسم غير موجود')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'العودة إلى الصفحة الرئيسية' })).toHaveAttribute('href', '/')
})
