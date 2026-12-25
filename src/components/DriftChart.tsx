import type { Drift } from '../engine/drift'

const pct = (v: number) => `${Math.round(Math.abs(v) * 100)}%`

export function driftSentence(d: Drift): string {
  if (d.verdict === 'unclear') return 'There are too few papers here to tell. This check needs at least 8.'
  if (d.verdict === 'steady') return `No clear sign of it. Across ${d.papers} papers, similar answers got similar marks whether you marked them early or late.`
  const luck = d.chance < 0.001 ? 'less than 1 time in 1,000' : `about ${Math.max(1, Math.round(d.chance * 1000))} times in 1,000`
  return `Yes, you got ${d.verdict}. By the last paper, similar answers were getting marks about ${pct(d.change)} of the maximum ${d.verdict === 'stricter' ? 'lower' : 'higher'} than at the start. Shuffling the papers gives a change this large ${luck}.`
}

const W = 760
const H = 230
const PAD = { left: 64, right: 12, top: 16, bottom: 34 }

export function DriftChart({ drift }: { drift: Drift }) {
  const xs = drift.points.map((p) => p.position)
  const lo = Math.min(...xs)
  const hi = Math.max(...xs)
  const reach = Math.max(0.15, ...drift.points.map((p) => Math.abs(p.value))) * 1.1
  const x = (v: number) => PAD.left + ((v - lo) / Math.max(1, hi - lo)) * (W - PAD.left - PAD.right)
  const y = (v: number) => PAD.top + ((reach - v) / (2 * reach)) * (H - PAD.top - PAD.bottom)
  const [a, b] = drift.trend
  return (
    <figure className="chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={driftSentence(drift)}>
        <line className="axis" x1={PAD.left} x2={W - PAD.right} y1={y(0)} y2={y(0)} />
        <text x={PAD.left - 10} y={PAD.top + 10} textAnchor="end">
          Kinder
        </text>
        <text x={PAD.left - 10} y={y(0) + 4} textAnchor="end">
          Usual
        </text>
        <text x={PAD.left - 10} y={H - PAD.bottom} textAnchor="end">
          Stricter
        </text>
        {drift.points.map((p) => (
          <circle key={p.position} cx={x(p.position)} cy={y(p.value)} r={4.5}>
            <title>{`Paper ${p.position}: ${pct(p.value)} ${p.value < 0 ? 'stricter' : 'kinder'} than your usual`}</title>
          </circle>
        ))}
        {a && b && <line className="trend" x1={x(a.position)} y1={y(a.value)} x2={x(b.position)} y2={y(b.value)} />}
        <text x={PAD.left} y={H - 8}>
          First paper
        </text>
        <text x={W - PAD.right} y={H - 8} textAnchor="end">
          Last paper
        </text>
      </svg>
      <figcaption>Each dot is one paper. Its height shows how its marks compare with what you gave similar answers.</figcaption>
    </figure>
  )
}
