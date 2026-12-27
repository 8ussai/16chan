import { useId, useRef, type ChangeEvent } from 'react'
import { errorMessage } from '../api/errorMessage.ts'
import type { Picture, Pictures } from '../image/usePictures.ts'
import { Button } from './Button.tsx'

const STATUS: Record<Picture['status'], string> = {
  waiting: 'تنتظر',
  checking: 'تُفحص…',
  ready: 'جاهزة',
  blocked: 'مرفوضة',
  failed: 'لم تُفحص',
}

type PictureFieldProps = {
  pictures: Pictures
  limit: number
  disabled?: boolean
}

/** Adds, shows and removes the pictures of a post, with the state of each one. */
export function PictureField({ pictures: { pictures, tooMany, add, remove, retry }, limit, disabled }: PictureFieldProps) {
  const labelId = useId()
  const field = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const problems = pictures.flatMap(({ key, error }, index) => (error ? [{ key, error, place: index + 1 }] : []))

  function handleFiles(event: ChangeEvent<HTMLInputElement>) {
    const files = [...(event.target.files ?? [])]
    event.target.value = '' // so the same picture can be chosen again after removing it
    if (files.length > 0) add(files)
  }

  function handleRemove(key: number) {
    remove(key)
    // The button that had the focus is gone.
    field.current?.focus()
  }

  return (
    <div ref={field} className="field picture-field" role="group" aria-labelledby={labelId} tabIndex={-1}>
      <p id={labelId} className="field-label">
        {limit === 1 ? 'صورة (اختيارية)' : 'الصور (اختيارية)'}
      </p>

      {pictures.length > 0 && (
        <ol className="picture-list">
          {pictures.map(({ key, status, file, preview }, index) => (
            <li key={key} className={`picture picture-${status}`}>
              {preview && <img src={preview} alt={`الصورة ${index + 1}`} draggable={false} />}
              <span className="picture-status">{STATUS[status]}</span>
              <button
                type="button"
                className="picture-button picture-remove"
                aria-label={`احذف الصورة ${index + 1}`}
                onClick={() => handleRemove(key)}
                disabled={disabled}
              >
                ×
              </button>
              {status === 'failed' && file && (
                <button type="button" className="picture-retry" onClick={() => retry(key)} disabled={disabled}>
                  حاول مرة أخرى
                </button>
              )}
            </li>
          ))}
        </ol>
      )}

      {problems.map(({ key, error, place }) => (
        <p key={key} className="field-error" role="alert">
          {limit > 1 && `الصورة ${place}: `}
          {errorMessage(error)}
        </p>
      ))}
      {tooMany && (
        <p className="field-error" role="alert">
          {limit === 1 ? 'يمكنك إضافة صورة واحدة فقط.' : `يمكنك إضافة ${limit} صور فقط.`}
        </p>
      )}
      <p className="sr-only" role="status">
        {progress(pictures)}
      </p>

      <input
        ref={input}
        type="file"
        accept="image/*"
        multiple={limit > 1}
        aria-label={limit === 1 ? 'اختر صورة' : 'اختر صورًا'}
        onChange={handleFiles}
        disabled={disabled}
        hidden
      />
      {pictures.length < limit && (
        <Button variant="secondary" className="picture-add" onClick={() => input.current?.click()} disabled={disabled}>
          {limit === 1 ? 'أضف صورة' : 'أضف صورًا'}
        </Button>
      )}
      {limit > 1 && (
        <p className="field-counter" dir="ltr">
          {pictures.length} / {limit}
        </p>
      )}
    </div>
  )
}

/** For screen readers. Problems have their own messages. */
function progress(pictures: Picture[]): string {
  if (pictures.length === 0) return ''
  if (pictures.some(({ status }) => status === 'waiting' || status === 'checking')) return 'جارٍ فحص الصور…'
  return pictures.every(({ status }) => status === 'ready') ? 'انتهى الفحص، وكل الصور جاهزة.' : ''
}
