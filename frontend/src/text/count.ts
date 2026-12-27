const plural = new Intl.PluralRules('ar')
const number = new Intl.NumberFormat('ar-u-nu-latn')

type Forms = {
  zero: string
  one: string
  two: string
  /** 3 to 10 */
  few: string
  /** 11 to 99 */
  many: string
  /** 100, 101, 102, 200... */
  other: string
}

function count(value: number, forms: Forms): string {
  const form = plural.select(value)
  if (form === 'zero' || form === 'one' || form === 'two') return forms[form]
  return `${number.format(value)} ${forms[form]}`
}

/** "لا ردود"، "رد واحد"، "ردان"، "3 ردود"، "11 ردًا"، "100 رد" */
export function replyCount(value: number): string {
  return count(value, {
    zero: 'لا ردود',
    one: 'رد واحد',
    two: 'ردان',
    few: 'ردود',
    many: 'ردًا',
    other: 'رد',
  })
}

/** "صورة واحدة"، "صورتان"، "3 صور" */
export function pictureCount(value: number): string {
  return count(value, {
    zero: 'لا صور',
    one: 'صورة واحدة',
    two: 'صورتان',
    few: 'صور',
    many: 'صورة',
    other: 'صورة',
  })
}

/** Used after "بعد": "ثانيتين"، "5 ثوانٍ"، "30 ثانية" */
export function secondCount(value: number): string {
  return count(value, {
    zero: 'لحظة',
    one: 'ثانية واحدة',
    two: 'ثانيتين',
    few: 'ثوانٍ',
    many: 'ثانية',
    other: 'ثانية',
  })
}

/** 1234 becomes "1,234" */
export function formatNumber(value: number): string {
  return number.format(value)
}
