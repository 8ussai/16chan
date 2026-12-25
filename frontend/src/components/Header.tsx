import { Link } from 'react-router'

export function Header() {
  return (
    <header className="header">
      <div className="header-inner">
        <Link to="/" className="logo" dir="ltr" aria-label="16chan، الصفحة الرئيسية">
          16<span>chan</span>
        </Link>
      </div>
    </header>
  )
}
