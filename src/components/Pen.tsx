export type Ink = 'first' | 'second'

/** A mark written in pen. Red is the first marker, green is the second look. */
export function PenMark({ value, max, ink = 'first', ring = false, label }: { value: number; max?: number; ink?: Ink; ring?: boolean; label?: string }) {
  return (
    <span className={`pen pen-${ink}`} role="img" aria-label={label ?? `${format(value)}${max ? ` out of ${format(max)}` : ''}`}>
      <span aria-hidden="true" className="pen-value">
        {format(value)}
      </span>
      {ring && <Ring />}
    </span>
  )
}

export function Ring() {
  return (
    <svg className="ring" viewBox="0 0 100 64" preserveAspectRatio="none" aria-hidden="true">
      <path pathLength={1} d="M20 38C13 17 44 5 69 9c26 5 30 31 5 43-25 11-62 5-64-17C9 20 31 7 58 6" />
    </svg>
  )
}

export const format = (n: number) => (Number.isInteger(n) ? String(n) : String(Math.round(n * 100) / 100))
