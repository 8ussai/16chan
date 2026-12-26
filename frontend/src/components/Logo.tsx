const LEAF = 'M0 0C-7-8-22-15-23-29C-23-39-15-45-6-44C-3-44-1-43 0-42C1-43 3-44 6-44C15-45 23-39 23-29C22-15 7-8 0 0Z'
const SMALL_LEAF = 'M0 0C-7-4-10-9-7-14Q-4-18 0-19Q4-18 7-14C10-9 7-4 0 0Z'
const STEM = 'M16 32C19 39 22 43 27 48'

/**
 * A navy clover with four leaves, and a small pink clover with three leaves inside each one:
 * 4 big leaves + 12 small leaves = 16.
 */
export function Logo({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="-54 -54 108 108" aria-hidden="true">
      <path d={STEM} fill="none" stroke="#ffffff" strokeWidth="9" strokeLinecap="round" />
      <path d={STEM} fill="none" stroke="#0f1b3d" strokeWidth="4" strokeLinecap="round" />
      {[45, 135, 225, 315].map((angle) => (
        <g key={angle} transform={`rotate(${angle}) translate(0 -5)`}>
          <path d={LEAF} fill="#0f1b3d" stroke="#ffffff" strokeWidth="3" strokeLinejoin="round" />
          <path d="M0-25V-9" stroke="#ff3d8b" strokeWidth="2.5" strokeLinecap="round" />
          {[0, 120, 240].map((small) => (
            <path key={small} d={SMALL_LEAF} fill="#ff3d8b" transform={`translate(0 -25) rotate(${small}) scale(0.72)`} />
          ))}
        </g>
      ))}
    </svg>
  )
}
