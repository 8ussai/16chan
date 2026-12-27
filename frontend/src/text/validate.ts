export const TITLE_LIMIT = 100
export const BODY_LIMIT = 2000
export const THREAD_IMAGES = 7
export const REPLY_IMAGES = 1

/** Counts characters like the server does: an emoji is 1, and the spaces around the text are 0. */
export function textLength(text: string): number {
  return [...text.trim()].length
}

/** True when there are letters, and all of them are Arabic. The server has the same rule. */
export function isArabic(text: string): boolean {
  // ـ only stretches a word, so it is not counted.
  const letters = text.replaceAll('ـ', '').match(/\p{L}/gu) ?? []
  return letters.length > 0 && letters.every((letter) => /\p{Script=Arabic}/u.test(letter))
}

/** Removes the letters of other languages. Numbers, symbols and emoji stay. */
export function keepArabic(text: string): string {
  // "scx" also covers the marks that Arabic shares with other languages, such as ـ and the harakat.
  return text.replace(/(?!\p{scx=Arabic})\p{L}\p{M}*/gu, '')
}

/** Returns the Arabic message of the first problem, or undefined when the text can be sent. */
export function checkText(text: string, limit: number): string | undefined {
  const length = textLength(text)
  if (length === 0) return 'هذا الحقل فارغ.'
  if (length > limit) return `النص أطول من المسموح (${limit} حرف).`
  if (!isArabic(text)) return 'اكتب نصًا بالعربية.'
  return undefined
}
