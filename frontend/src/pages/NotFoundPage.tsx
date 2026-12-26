import { Link } from 'react-router'
import { NotFound } from '../components/NotFound.tsx'

export function NotFoundPage() {
  return (
    <NotFound title="هذه الصفحة غير موجودة">
      <Link to="/">العودة إلى الصفحة الرئيسية</Link>
    </NotFound>
  )
}
