import { useRef, useState, type PointerEvent } from 'react'

type Drag = { key: number; from: number; to: number; startX: number; startY: number; x: number; y: number }

/**
 * Drag and drop with pointer events, because the drag and drop of the browser does not work with touch.
 * The item follows the finger, and the order changes only when it is dropped.
 */
export function useDragOrder(onDrop: (key: number, place: number) => void) {
  const list = useRef<HTMLOListElement>(null)
  const [drag, setDrag] = useState<Drag | null>(null)

  /** The place under the finger. The dragged item is always under it, so it is skipped. */
  function placeAt(x: number, y: number, from: number): number {
    const items = [...(list.current?.children ?? [])]
    const place = items.findIndex((item, index) => {
      const box = item.getBoundingClientRect()
      return index !== from && x >= box.left && x <= box.right && y >= box.top && y <= box.bottom
    })
    return place === -1 ? from : place
  }

  function handlers(key: number, from: number) {
    return {
      onPointerDown(event: PointerEvent<HTMLElement>) {
        if (event.button !== 0) return
        // The moves arrive here even when the finger leaves the item.
        event.currentTarget.setPointerCapture(event.pointerId)
        const { clientX: x, clientY: y } = event
        setDrag({ key, from, to: from, startX: x, startY: y, x, y })
      },
      onPointerMove(event: PointerEvent<HTMLElement>) {
        const { clientX: x, clientY: y } = event
        if (drag) setDrag({ ...drag, x, y, to: placeAt(x, y, drag.from) })
      },
      onPointerUp() {
        if (drag && drag.to !== drag.from) onDrop(drag.key, drag.to)
        setDrag(null)
      },
      onPointerCancel() {
        setDrag(null)
      },
    }
  }

  return { list, drag, handlers }
}
