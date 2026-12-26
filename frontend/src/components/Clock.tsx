/** Digits like an old digital clock. The unlit parts of each digit are visible behind them. */
export function Clock({ value }: { value: string }) {
  return (
    <span className="clock" dir="ltr" aria-hidden="true" data-off={value.replace(/\d/g, '8')}>
      <span>{value}</span>
    </span>
  )
}
