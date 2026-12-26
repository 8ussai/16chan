import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { expect, test } from 'vitest'
import { TextField } from './TextField.tsx'

function Example({ multiline, error }: { multiline?: boolean; error?: string }) {
  const [value, setValue] = useState('')
  return <TextField label="النص" value={value} onChange={setValue} multiline={multiline} error={error} />
}

test.each([
  { name: 'one line', multiline: false, tag: 'INPUT' },
  { name: 'many lines', multiline: true, tag: 'TEXTAREA' },
])('can be typed in with the keyboard: $name', async ({ multiline, tag }) => {
  const user = userEvent.setup()
  render(<Example multiline={multiline} />)

  await user.tab()
  await user.keyboard('السلام عليكم')

  const field = screen.getByLabelText('النص')
  expect(field.tagName).toBe(tag)
  expect(field).toHaveFocus()
  expect(field).toHaveValue('السلام عليكم')
  expect(field).toBeValid()
})

test('connects the error message to the field', () => {
  render(<Example error="النص فارغ" />)

  const field = screen.getByLabelText('النص')
  expect(field).toBeInvalid()
  expect(field).toHaveAccessibleDescription('النص فارغ')
  expect(screen.getByRole('alert')).toHaveTextContent('النص فارغ')
})

test('only Arabic letters can be written', async () => {
  const user = userEvent.setup()
  render(<Example />)
  const field = screen.getByLabelText('النص')

  await user.type(field, 'مرحبا hello 123 😀!')
  expect(field).toHaveValue('مرحبا  123 😀!')
  expect(screen.getByRole('status')).toHaveTextContent('الكتابة بالعربية فقط')

  await user.clear(field)
  await user.paste('Привет كـتابٌ é 你好')
  expect(field).toHaveValue(' كـتابٌ  ')
})

test('a blocked letter does not move the cursor', async () => {
  const user = userEvent.setup()
  render(<Example />)
  const field = screen.getByLabelText<HTMLInputElement>('النص')

  await user.type(field, 'كتاب')
  field.setSelectionRange(2, 2)
  await user.keyboard('xو')
  expect(field).toHaveValue('كتواب')
})
