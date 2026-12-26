import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { expect, test } from 'vitest'
import App from './App.tsx'
import { answerApi } from './test/fetch.ts'

const topics = [
  { slug: 'football', name: 'كرة القدم', description: 'رياضة' },
  { slug: 'movies', name: 'الأفلام', description: 'ترفيه' },
]

const site = {
  '/api/topics': [200, { topics }],
  '/api/stats': [200, { total_posts: 1234 }],
} satisfies Parameters<typeof answerApi>[0]

function openPage(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  )
}

test('the first Tab reaches the skip link, the second reaches the logo', async () => {
  answerApi(site)
  const user = userEvent.setup()
  openPage('/')

  await user.tab()
  expect(screen.getByRole('link', { name: 'انتقل إلى المحتوى' })).toHaveFocus()
  await user.tab()
  expect(screen.getByRole('link', { name: /الصفحة الرئيسية/ })).toHaveFocus()
})

test('a new page starts at its top, with the focus on its content', async () => {
  answerApi(site)
  const user = userEvent.setup()
  openPage('/')
  expect(document.body).toHaveFocus()

  await user.click(await screen.findByRole('link', { name: 'كرة القدم' }))
  expect(screen.getByRole('main')).toHaveFocus()
  expect(window.scrollTo).toHaveBeenCalledWith(0, 0)
})

test('the top bar links to every topic by its Arabic name', async () => {
  answerApi(site)
  openPage('/')

  expect(screen.getByText('جارٍ تحميل الأقسام…')).toBeInTheDocument()
  const bar = within(await screen.findByRole('navigation', { name: 'الأقسام' }))
  const links = bar.getAllByRole('link')
  expect(links.map((link) => link.textContent)).toEqual(['كرة القدم', 'الأفلام'])
  expect(links.map((link) => link.getAttribute('href'))).toEqual(['/football', '/movies'])
})

test('home has a block for every topic', async () => {
  answerApi(site)
  openPage('/')

  const section = within(screen.getByRole('region', { name: 'اختر قسمًا وابدأ' }))
  expect(await section.findByRole('link', { name: 'كرة القدم رياضة' })).toHaveAttribute('href', '/football')
  expect(section.getAllByRole('link')).toHaveLength(2)
})

test('home shows the introduction, timeline, thanks and footer', async () => {
  answerApi(site)
  openPage('/')

  expect(screen.getByRole('heading', { level: 1, name: '16تشان' })).toBeInTheDocument()
  const timeline = within(screen.getByRole('region', { name: 'من أين جاءت الفكرة؟' }))
  expect(timeline.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent)).toEqual([
    '2channel',
    '4chan',
    '8chan',
    '16تشان',
  ])
  expect(timeline.getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual([
    'https://5ch.io/',
    'https://www.4chan.org/',
    'https://8ch.net/',
    'https://ar.wikipedia.org/wiki/كريستوفر_بول',
  ])
  expect(timeline.getByText(/شكرًا على الإلهام/)).toHaveTextContent('2channel و4chan و8chan')
  expect(screen.getByRole('contentinfo')).toHaveTextContent(`© 16تشان ${new Date().getFullYear()}`)
  expect(await screen.findByText('إجمالي المنشورات: 1,234')).toBeInTheDocument()
})

test('the top bar shows an error, then loads the topics after retrying', async () => {
  answerApi({})
  const user = userEvent.setup()
  openPage('/')

  expect(await screen.findByText(/تعذر تحميل الأقسام/)).toBeInTheDocument()

  answerApi(site)
  await user.click(screen.getByRole('button', { name: 'أعد المحاولة' }))
  expect(await screen.findByRole('link', { name: 'كرة القدم' })).toBeInTheDocument()
  expect(screen.queryByText(/تعذر تحميل الأقسام/)).not.toBeInTheDocument()
})

test('the top bar says so when there are no topics', async () => {
  answerApi({ ...site, '/api/topics': [200, { topics: [] }] })
  openPage('/')
  expect(await screen.findByText('لا توجد أقسام بعد')).toBeInTheDocument()
})

test('the footer hides the counter when it fails to load', async () => {
  answerApi({ '/api/topics': site['/api/topics'] })
  openPage('/')
  await screen.findByRole('navigation', { name: 'الأقسام' })
  expect(screen.getByRole('contentinfo')).not.toHaveTextContent('إجمالي المنشورات')
})
