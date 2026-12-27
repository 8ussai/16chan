import { useId, useRef, useState, type ChangeEvent, type KeyboardEvent } from 'react'
import { errorMessage } from '../api/errorMessage.ts'
import type { Picture, Pictures } from '../image/usePictures.ts'
import { Button } from './Button.tsx'
import { useDragOrder } from './useDragOrder.ts'

const STATUS: Record<Picture['status'], string> = {
  waiting: 'تنتظر',
  checking: 'تُفحص…',
  ready: 'جاهزة',
  blocked: 'مرفوضة',
  failed: 'لم تُفحص',
}

/** The page is right to left, so the left arrow is the next place. */
const ARROWS: Record<string, number> = { ArrowRight: -1, ArrowUp: -1, ArrowLeft: 1, ArrowDown: 1 }

type PictureFieldProps = {
  pictures: Pictures
  limit: number
  disabled?: boolean
}

/** Adds, shows, sorts and removes the pictures of a post, with the state of each one. */
export function PictureField({ pictures: state, limit, disabled }: PictureFieldProps) {
  const { pictures, tooMany, add, remove, retry } = state
  const labelId = useId()
  const field = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const [moved, setMoved] = useState('')
  const { list, drag, handlers } = useDragOrder(moveTo)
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

  function moveTo(key: number, place: number) {
    state.move(key, place)
    setMoved(`الصورة الآن في المكان ${place + 1} من ${pictures.length}.`)
  }

  function handleArrows(event: KeyboardEvent, key: number, place: number) {
    const next = place + (ARROWS[event.key] ?? 0)
    if (next === place) return
    event.preventDefault() // the arrows also scroll the page
    if (next >= 0 && next < pictures.length) moveTo(key, next)
  }

  /** The dragged picture follows the finger, and the place under it is marked. */
  function dragProps(key: number, index: number, status: string) {
    if (drag?.key === key) {
      const style = { transform: `translate(${drag.x - drag.startX}px, ${drag.y - drag.startY}px)` }
      return { className: `picture picture-${status} picture-dragged`, style }
    }
    const isTarget = drag !== null && drag.to === index
    return { className: `picture picture-${status}${isTarget ? ' picture-target' : ''}` }
  }

  return (
    <div ref={field} className="field picture-field" role="group" aria-labelledby={labelId} tabIndex={-1}>
      <p id={labelId} className="field-label">
        {limit === 1 ? 'صورة (اختيارية)' : 'الصور (اختيارية)'}
      </p>

      {pictures.length > 0 && (
        <ol ref={list} className="picture-list">
          {pictures.map(({ key, status, file, preview }, index) => (
            <li key={key} {...dragProps(key, index, status)}>
              {preview && <img src={preview} alt={`الصورة ${index + 1}`} draggable={false} />}
              <span className="picture-status">{STATUS[status]}</span>
              {pictures.length > 1 && (
                <button
                  type="button"
                  className="picture-button picture-grip"
                  aria-label={`غيّر مكان الصورة ${index + 1} بالأسهم`}
                  onKeyDown={(event) => handleArrows(event, key, index)}
                  disabled={disabled}
                  {...handlers(key, index)}
                />
              )}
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

      {pictures.length > 1 && <p className="field-hint">اسحب الصور من النقاط لترتيبها. الأولى تظهر في قائمة المواضيع.</p>}
      <p className="sr-only" role="status">
        {moved}
      </p>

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
