import { secondCount } from '../text/count.ts'
import { ApiError } from './client.ts'

const LABELS: Record<string, string> = {
  insult: 'سبّ وشتم',
  religious_offense: 'إساءة للدين أو ترويج للمحرمات',
  obscenity: 'فحش ومحتوى جنسي',
  hate_incitement: 'كراهية وتحريض',
}

/** The Arabic message shown to the visitor for a failed API call. */
export function errorMessage(error: unknown): string {
  const code = error instanceof ApiError ? error.code : 'internal'

  switch (code) {
    case 'network':
      return 'تعذر الاتصال بالخادم. تحقق من اتصالك بالإنترنت.'
    case 'invalid_input':
      return 'النص فارغ أو أطول من المسموح.'
    case 'not_arabic':
      return 'اكتب بالعربية: يجب أن تكون معظم الحروف عربية.'
    case 'not_found':
      return 'لا يمكن النشر هنا، فقد اختفى الموضوع أو القسم.'
    case 'rejected':
      return rejectedMessage((error as ApiError).labels)
    case 'rate_limited':
      return rateLimitedMessage((error as ApiError).retryAfter)
    case 'moderation_unavailable':
      return 'فحص النصوص متوقف الآن، ولا يمكن النشر بدونه. حاول بعد قليل.'
    default:
      return 'حدثت مشكلة في الخادم. حاول بعد قليل.'
  }
}

function rejectedMessage(labels: string[]): string {
  const reasons = labels.map((label) => LABELS[label]).filter((reason) => reason !== undefined)
  if (reasons.length === 0) return 'لم يُنشر النص لأنه يخالف القواعد.'
  return `لم يُنشر النص، فقد يحتوي على: ${reasons.join('، ')}.`
}

function rateLimitedMessage(seconds?: number): string {
  if (seconds === undefined) return 'أنت تنشر بسرعة. انتظر قليلًا ثم حاول مرة أخرى.'
  return `أنت تنشر بسرعة. حاول بعد ${secondCount(Math.ceil(seconds))}.`
}

/** True when the page does not exist: missing, hidden or expired, or a broken address. */
export function isNotFound(error: unknown): boolean {
  return error instanceof ApiError && (error.code === 'not_found' || error.code === 'invalid_input')
}
