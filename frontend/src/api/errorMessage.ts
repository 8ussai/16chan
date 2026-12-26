import { ApiError } from './client.ts'

/** The Arabic message shown to the visitor for a failed API call. */
export function errorMessage(error: unknown): string {
  if (error instanceof ApiError && error.code === 'network') {
    return 'تعذر الاتصال بالخادم. تحقق من اتصالك بالإنترنت.'
  }
  return 'حدثت مشكلة في الخادم. حاول بعد قليل.'
}

/** True when the page does not exist: missing, hidden or expired, or a broken address. */
export function isNotFound(error: unknown): boolean {
  return error instanceof ApiError && (error.code === 'not_found' || error.code === 'invalid_input')
}
