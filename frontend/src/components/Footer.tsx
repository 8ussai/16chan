import { getTotalPosts } from '../api/client.ts'
import { useLoad } from '../api/useLoad.ts'
import { formatNumber } from '../text/count.ts'

const YEAR = new Date().getFullYear()

export function Footer() {
  const { state } = useLoad(getTotalPosts)

  return (
    <footer className="footer">
      {/* The counter is an extra: if it fails to load, the footer just does not show it. */}
      {state.status === 'ready' && (
        <p>
          إجمالي المنشورات: <strong>{formatNumber(state.data)}</strong>
        </p>
      )}
      <p>
        © {YEAR} <bdi>16chan</bdi>. جميع الحقوق محفوظة.
      </p>
    </footer>
  )
}
