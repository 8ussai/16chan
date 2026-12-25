import { Outlet } from 'react-router'
import { useLoadTopics } from '../api/useTopics.ts'
import { Footer } from './Footer.tsx'
import { Header } from './Header.tsx'

/** The frame around every page. The current page is shown in <Outlet />. */
export function Layout() {
  const topics = useLoadTopics()

  return (
    <>
      <a href="#main" className="skip-link">
        انتقل إلى المحتوى
      </a>
      <Header topics={topics} />
      <main id="main" className="main" tabIndex={-1}>
        <Outlet context={topics} />
      </main>
      <Footer />
    </>
  )
}
