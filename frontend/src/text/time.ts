const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

// The browser knows the Arabic plural forms: دقيقتين، 5 دقائق، 11 دقيقة
const relative = new Intl.RelativeTimeFormat('ar-u-nu-latn')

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
