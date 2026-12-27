import { useId } from 'react'
import type { ImagePosition } from '../api/client.ts'

const POSITIONS: { value: ImagePosition; label: string }[] = [
  { value: 'top', label: 'فوق' },
  { value: 'bottom', label: 'تحت' },
  { value: 'right', label: 'يمين' },
  { value: 'left', label: 'يسار' },
]

type PositionPickerProps = {
  value: ImagePosition
  onChange: (value: ImagePosition) => void
  disabled?: boolean
}

/** Chooses the place of the pictures next to the text. Phones have no room for left and right, so the CSS hides them. */
export function PositionPicker({ value, onChange, disabled }: PositionPickerProps) {
  const name = useId()

  return (
    <fieldset className="position-picker" disabled={disabled}>
      <legend className="field-label">مكان الصور من النص</legend>
      {POSITIONS.map((position) => (
        <label key={position.value} className={`position position-${position.value}`}>
          <input
            type="radio"
            className="sr-only"
            name={name}
            value={position.value}
            checked={value === position.value}
            onChange={() => onChange(position.value)}
          />
          <span className="position-drawing" aria-hidden="true">
            <span className="position-picture" />
            <span className="position-text" />
          </span>
          {position.label}
        </label>
      ))}
    </fieldset>
  )
}
