import { expect, test } from 'vitest'
import { checkText, isArabic, textLength } from './validate.ts'

test.each([
  ['مرحبا', 5],
  ['  مرحبا \n', 5],
  ['😀😀', 2],
  ['   ', 0],
])('counts the characters of "%s"', (text, expected) => {
  expect(textLength(text)).toBe(expected)
})

test.each([
  ['مرحبا بالجميع', true],
  ['أنا أحب لعبة FIFA', false],
  ['فاز 3-1 😀!', true],
  ['جـــــــميل', true],
  ['hello', false],
  ['12345 😀 !!', false],
  ['مَرْحَبًا', true],
])('is "%s" Arabic?', (text, expected) => {
  expect(isArabic(text)).toBe(expected)
})

test('accepts a text up to the limit, and refuses one more', () => {
  expect(checkText('ا'.repeat(100), 100)).toBeUndefined()
  expect(checkText('ا'.repeat(101), 100)).toContain('أطول من المسموح')
  expect(checkText(` ${'ا'.repeat(100)} `, 100)).toBeUndefined()
})

test('refuses empty and foreign text', () => {
  expect(checkText(' \n ', 100)).toContain('فارغ')
  expect(checkText('hello', 100)).toContain('العربية')
})
