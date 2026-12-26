import { expect, test } from 'vitest'
import { formatNumber, replyCount, secondCount } from './count.ts'
import { clockLeft, lifeLeft, timeAgo, timeLeft } from './time.ts'

const now = Date.parse('2026-12-25T12:00:00Z')
const SECOND = 1000
const MINUTE = 60 * SECOND
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

const at = (time: number) => new Date(time).toISOString()

test.each([
  [-5 * SECOND, 'الآن'], // the visitor's clock can be a little behind the server
  [59 * SECOND, 'الآن'],
  [MINUTE, 'قبل دقيقة واحدة'],
  [2 * MINUTE, 'قبل دقيقتين'],
  [5 * MINUTE, 'قبل 5 دقائق'],
  [11 * MINUTE, 'قبل 11 دقيقة'],
  [HOUR - 1, 'قبل 59 دقيقة'],
  [HOUR, 'قبل ساعة واحدة'],
  [2 * HOUR, 'قبل ساعتين'],
  [3 * HOUR, 'قبل 3 ساعات'],
  [DAY - 1, 'قبل 23 ساعة'],
  [DAY, 'قبل يوم واحد'],
  [2 * DAY, 'قبل يومين'],
  [12 * DAY, 'قبل 12 يومًا'],
])('time ago: %i ms', (age, expected) => {
  expect(timeAgo(at(now - age), now)).toBe(expected)
})

test.each([
  [-SECOND, 'انتهى'],
  [0, 'انتهى'],
  [30 * SECOND, 'يختفي خلال أقل من دقيقة'],
  [2 * MINUTE, 'يختفي خلال دقيقتين'],
  [HOUR, 'يختفي خلال ساعة واحدة'],
  [10 * HOUR, 'يختفي خلال 10 ساعات'],
  [48 * HOUR - 1, 'يختفي خلال 47 ساعة'],
])('time left: %i ms', (left, expected) => {
  expect(timeLeft(at(now + left), now)).toBe(expected)
})

test.each([
  [0, 'لا ردود'],
  [1, 'رد واحد'],
  [2, 'ردان'],
  [3, '3 ردود'],
  [10, '10 ردود'],
  [11, '11 ردًا'],
  [99, '99 ردًا'],
  [100, '100 رد'],
  [102, '102 رد'],
  [103, '103 ردود'],
])('reply count: %i', (value, expected) => {
  expect(replyCount(value)).toBe(expected)
})

test.each([
  [1, 'ثانية واحدة'],
  [2, 'ثانيتين'],
  [5, '5 ثوانٍ'],
  [30, '30 ثانية'],
])('seconds: %i', (value, expected) => {
  expect(secondCount(value)).toBe(expected)
})

test('separates thousands', () => {
  expect(formatNumber(1234567)).toBe('1,234,567')
})

test.each([
  [48 * HOUR, '48:00', 1],
  [36 * HOUR + 5 * MINUTE + 59 * SECOND, '36:05', 0.75],
  [59 * SECOND, '00:00', 0],
  [-HOUR, '00:00', 0],
])('countdown: %i ms', (left, clock, life) => {
  expect(clockLeft(at(now + left), now)).toBe(clock)
  expect(lifeLeft(at(now + left), now)).toBeCloseTo(life, 2)
})
