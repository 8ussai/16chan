const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

// The browser knows the Arabic plural forms: دقيقتين، 5 دقائق، 11 دقيقة
const relative = new Intl.RelativeTimeFormat('ar-u-nu-latn')

/** A thread disappears 48 hours after its last reply. */
const LIFE = 48 * HOUR

/** How long ago something happened: "قبل 5 دقائق" */
export function timeAgo(date: string, now: number): string {
  const age = now - Date.parse(date)
  if (age < MINUTE) return 'الآن'
  if (age < HOUR) return relative.format(-Math.floor(age / MINUTE), 'minute')
  if (age < DAY) return relative.format(-Math.floor(age / HOUR), 'hour')
  return relative.format(-Math.floor(age / DAY), 'day')
}

/** When a thread disappears: "يختفي خلال 5 ساعات" */
export function timeLeft(expiresAt: string, now: number): string {
  const left = Date.parse(expiresAt) - now
  if (left <= 0) return 'انتهى'
  if (left < MINUTE) return 'يختفي خلال أقل من دقيقة'
  if (left < HOUR) return `يختفي ${relative.format(Math.floor(left / MINUTE), 'minute')}`
  return `يختفي ${relative.format(Math.floor(left / HOUR), 'hour')}`
}

/** The hours and minutes until a thread disappears: "46:05" */
export function clockLeft(expiresAt: string, now: number): string {
  const minutes = Math.max(0, Math.floor((Date.parse(expiresAt) - now) / MINUTE))
  const two = (value: number) => String(value).padStart(2, '0')
  return `${two(Math.floor(minutes / 60))}:${two(minutes % 60)}`
}

/** How much of the 48 hours is left, from 1 (just replied) to 0 (gone). */
export function lifeLeft(expiresAt: string, now: number): number {
  return Math.min(1, Math.max(0, (Date.parse(expiresAt) - now) / LIFE))
}
