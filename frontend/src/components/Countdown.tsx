import { clockLeft, lifeLeft, timeLeft } from '../text/time.ts'
import { Clock } from './Clock.tsx'

const LOW_LIFE = 0.125 // 6 of the 48 hours

/** The hours and minutes until a thread disappears, with a life bar. A new reply fills it again. */
export function Countdown({ expiresAt, now }: { expiresAt: string; now: number }) {
  const life = lifeLeft(expiresAt, now)

  return (
    <div className={life < LOW_LIFE ? 'countdown countdown-low' : 'countdown'} title={timeLeft(expiresAt, now)}>
      <span className="sr-only">{timeLeft(expiresAt, now)}</span>
      <span aria-hidden="true">يختفي خلال</span>
      <Clock value={clockLeft(expiresAt, now)} />
      <span className="life" aria-hidden="true">
        <span style={{ width: `${life * 100}%` }} />
      </span>
    </div>
  )
}
