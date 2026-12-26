import { useId } from 'react'
import { formatNumber } from '../text/count.ts'
import { textLength } from '../text/validate.ts'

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
        <textarea {...inputProps} onChange={(event) => onChange(event.target.value)} />
      ) : (
        <input type="text" {...inputProps} onChange={(event) => onChange(event.target.value)} />
      )}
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
