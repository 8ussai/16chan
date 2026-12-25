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

test('the top bar links to every topic by its slug', async () => {
  answerFetch(200, { topics })
  openPage('/')

  expect(screen.getByText('جارٍ تحميل الأقسام…')).toBeInTheDocument()
  const bar = within(await screen.findByRole('navigation', { name: 'الأقسام' }))
  const links = bar.getAllByRole('link')
  expect(links.map((link) => link.textContent)).toEqual(['/football', '/movies'])
  expect(links.map((link) => link.getAttribute('href'))).toEqual(['/football', '/movies'])
  expect(links[0]).toHaveAccessibleName('/football كرة القدم')
})

test('home shows the introduction, timeline, thanks and footer', () => {
  answerFetch(200, { topics })
  openPage('/')

  expect(screen.getByRole('heading', { level: 1, name: '16chan' })).toBeInTheDocument()
  const timeline = within(screen.getByRole('region', { name: 'من أين جاءت الفكرة؟' }))
  expect(timeline.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent)).toEqual([
    '2channel',
    '4chan',
    '8chan',
    '16chan',
  ])
  expect(timeline.getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual([
    'https://5ch.io/',
    'https://www.4chan.org/',
    'https://8ch.net/',
  ])
  expect(timeline.getByText(/شكرًا على الإلهام/)).toHaveTextContent('2channel و4chan و8chan')
  expect(timeline.getByText('moot')).toBeInTheDocument()
  expect(screen.getByRole('contentinfo')).toHaveTextContent(`© ${new Date().getFullYear()} 16chan`)
})

test('the top bar shows an error, then loads the topics after retrying', async () => {
  breakFetch()
  const user = userEvent.setup()
  openPage('/')

  expect(await screen.findByText(/تعذر تحميل الأقسام/)).toBeInTheDocument()

  answerFetch(200, { topics })
  await user.click(screen.getByRole('button', { name: 'أعد المحاولة' }))
  expect(await screen.findByRole('link', { name: /كرة القدم/ })).toBeInTheDocument()
  expect(screen.queryByText(/تعذر تحميل الأقسام/)).not.toBeInTheDocument()
})

test('the top bar says so when there are no topics', async () => {
  answerFetch(200, { topics: [] })
  openPage('/')
  expect(await screen.findByText('لا توجد أقسام بعد')).toBeInTheDocument()
})

test('a topic page shows the name of its topic', async () => {
  answerFetch(200, { topics })
  openPage('/movies')
  expect(await screen.findByRole('heading', { level: 1, name: 'الأفلام' })).toBeInTheDocument()
  expect(screen.getByRole('link', { name: /الأفلام/ })).toHaveAttribute('aria-current', 'page')
})

test('an unknown topic shows a way back home', async () => {
  answerFetch(200, { topics })
  openPage('/unknown')
  expect(await screen.findByText('هذا القسم غير موجود')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'العودة إلى الصفحة الرئيسية' })).toHaveAttribute('href', '/')
})
