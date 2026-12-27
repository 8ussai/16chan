import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach, beforeEach, vi } from 'vitest'

// jsdom does not have scrolling, files to show, or pointer capture.
Element.prototype.scrollTo = () => {}
Element.prototype.setPointerCapture = () => {}
URL.createObjectURL = () => 'blob:picture'
URL.revokeObjectURL = () => {}

beforeEach(() => {
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})
