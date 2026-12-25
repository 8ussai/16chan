import { useId } from 'react'

type TextFieldProps = {
  label: string
  value: string
  onChange: (value: string) => void
  error?: string
  multiline?: boolean
  placeholder?: string
  disabled?: boolean
}

export function TextField({ label, value, onChange, error, multiline = false, placeholder, disabled }: TextFieldProps) {
  const id = useId()
  const errorId = `${id}-error`

  const inputProps = {
    id,
    value,
    placeholder,
    disabled,
    className: 'field-input',
    'aria-invalid': error ? true : undefined,
    'aria-describedby': error ? errorId : undefined,
  }

  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {multiline ? (
        <textarea {...inputProps} onChange={(event) => onChange(event.target.value)} />
      ) : (
        <input type="text" {...inputProps} onChange={(event) => onChange(event.target.value)} />
      )}
      {error && (
        <p id={errorId} className="field-error" role="alert">
          {error}
        </p>
      )}
    </div>
  )
}
