import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'

/** Shows one item at a time. The browser does the swiping, with scroll snapping. */
export function Slider({ items }: { items: ReactNode[] }) {
  const track = useRef<HTMLUListElement>(null)
  const [index, setIndex] = useState(0)
  // Where a click is going to. The scrolling is slow, so a second fast click must count from here.
  const target = useRef(0)
  const stopped = useRef(0)

  useEffect(() => () => clearTimeout(stopped.current), [])

  function goTo(place: number) {
    if (!track.current || place < 0 || place >= items.length) return
    target.current = place
    // The page is right to left, so scrolling forward is negative.
    track.current.scrollTo({ left: -place * track.current.clientWidth })
  }

  function handleScroll() {
    if (!track.current?.clientWidth) return
    const place = Math.round(Math.abs(track.current.scrollLeft) / track.current.clientWidth)
    setIndex(place)
    clearTimeout(stopped.current)
    stopped.current = window.setTimeout(() => (target.current = place), 150)
  }

  function handleArrows(event: KeyboardEvent) {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
    event.preventDefault()
    goTo(target.current + (event.key === 'ArrowLeft' ? 1 : -1))
  }

  return (
    <div className="slider" role="group" aria-label="الصور" onKeyDown={handleArrows}>
      <ul ref={track} className="slider-track" onScroll={handleScroll}>
        {items.map((item, place) => (
          <li key={place}>{item}</li>
        ))}
      </ul>
      <div className="slider-controls">
        {/* A disabled button loses the focus, so at the ends it only looks disabled. */}
        <button
          type="button"
          className="slider-button"
          aria-label="الصورة السابقة"
          dir="ltr"
          aria-disabled={index === 0}
          onClick={() => goTo(target.current - 1)}
        >
          ›
        </button>
        <p dir="ltr" aria-live="polite">
          {index + 1} / {items.length}
        </p>
        <button
          type="button"
          className="slider-button"
          aria-label="الصورة التالية"
          dir="ltr"
          aria-disabled={index === items.length - 1}
          onClick={() => goTo(target.current + 1)}
        >
          ‹
        </button>
      </div>
    </div>
  )
}
