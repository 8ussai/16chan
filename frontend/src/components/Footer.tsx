import { getTotalPosts } from '../api/client.ts'
import { useLoad } from '../api/useLoad.ts'
import { formatNumber } from '../text/count.ts'
import { Clock } from './Clock.tsx'

const YEAR = new Date().getFullYear()

export function Footer() {
  const { state } = useLoad(getTotalPosts)

  return (
    <footer className="footer">
      {/* The counter is an extra: if it fails to load, the footer just does not show it. */}
      {state.status === 'ready' && (
        <div className="score glass">
          <p className="sr-only">إجمالي المنشورات: {formatNumber(state.data)}</p>
          <span aria-hidden="true">إجمالي المنشورات</span>
          <Clock value={String(state.data).padStart(6, '0')} />
        </div>
      )}
      <p>
        © <bdi>16تشان</bdi> {YEAR}. جميع الحقوق محفوظة.
      </p>
    </footer>
  )
}
