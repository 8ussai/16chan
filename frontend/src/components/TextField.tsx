import { useEffect, useId, useState, type ChangeEvent } from 'react'
import { formatNumber } from '../text/count.ts'
import { keepArabic, textLength } from '../text/validate.ts'

type TextFieldProps = {
  label: string
  value: string
  onChange: (value: string) => void
  /** Shows a counter, such as 12 / 100. */
  limit?: number
  error?: string
  multiline?: boolean
  placeholder?: string
  disabled?: boolean
}

export function TextField({
  label,
  value,
  onChange,
  limit,
  error,
  multiline = false,
  placeholder,
  disabled,
}: TextFieldProps) {
  const id = useId()
  const errorId = `${id}-error`
  const counterId = `${id}-counter`
  const length = textLength(value)
  // The time of the last blocked letter, or 0. The note about it stays for 4 seconds.
  const [blockedAt, setBlockedAt] = useState(0)

  useEffect(() => {
    if (blockedAt === 0) return
    const timer = setTimeout(() => setBlockedAt(0), 4000)
    return () => clearTimeout(timer)
  }, [blockedAt])

  function handleChange(event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) {
    const field = event.target
    const text = field.value
    const arabic = keepArabic(text)

    if (arabic !== text) {
      setBlockedAt(Date.now())
      // Changing the text moves the cursor to the end, so put it back.
      const cursor = keepArabic(text.slice(0, field.selectionStart ?? text.length)).length
      field.value = arabic
      field.setSelectionRange(cursor, cursor)
    }
    onChange(arabic)
  }

  const inputProps = {
    id,
    value,
    placeholder,
    disabled,
    dir: 'auto',
    className: 'field-input',
    'aria-invalid': error ? true : undefined,
    'aria-describedby': [error && errorId, limit && counterId].filter(Boolean).join(' ') || undefined,
  }

  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {multiline ? (
        <textarea {...inputProps} onChange={handleChange} />
      ) : (
        <input type="text" {...inputProps} onChange={handleChange} />
      )}
      <p className="field-note" role="status">
        {blockedAt > 0 && 'الكتابة بالعربية فقط، فحُذفت الحروف الأخرى.'}
      </p>
      {limit && (
        <p id={counterId} dir="ltr" className={length > limit ? 'field-counter field-counter-over' : 'field-counter'}>
          {formatNumber(length)} / {formatNumber(limit)}
        </p>
      )}
      {error && (
        <p id={errorId} className="field-error" role="alert">
          {error}
        </p>
      )}
    </div>
  )
}
