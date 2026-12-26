import { Outlet } from 'react-router'
import { getTopics } from '../api/client.ts'
import { useLoad } from '../api/useLoad.ts'
import { Footer } from './Footer.tsx'
import { Header } from './Header.tsx'
import { usePageFocus } from './usePageFocus.ts'

/** The frame around every page. The current page is shown in <Outlet />. */
export function Layout() {
  const topics = useLoad(getTopics)
  const main = usePageFocus()

  return (
    <>
      <a href="#main" className="skip-link">
        انتقل إلى المحتوى
      </a>
      <Header topics={topics} />
      <main ref={main} id="main" className="main" tabIndex={-1}>
        <Outlet />
      </main>
      <Footer />
    </>
  )
}
