import { Outlet } from 'react-router'
import { Header } from './Header.tsx'

/** The frame around every page. The current page is shown in <Outlet />. */
export function Layout() {
  return (
    <>
      <a href="#main" className="skip-link">
        انتقل إلى المحتوى
      </a>
      <Header />
      <main id="main" className="main" tabIndex={-1}>
        <Outlet />
      </main>
    </>
  )
}
