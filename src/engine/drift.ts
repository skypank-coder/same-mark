export interface Drift {
  /** Change in strictness from the first paper to the last, as a share of the maximum. Negative means stricter. */
  change: number
  /** How often shuffled papers show a change at least this large. */
  chance: number
  verdict: 'stricter' | 'kinder' | 'steady' | 'unclear'
  points: { position: number; value: number }[]
  trend: { position: number; value: number }[]
  papers: number
}

/** Small seeded generator, so the same file always gives the same answer. */
function mulberry32(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function slope(x: number[], y: number[]): number {
  const mx = x.reduce((a, b) => a + b, 0) / x.length
  const my = y.reduce((a, b) => a + b, 0) / y.length
  let top = 0
  let bottom = 0
  for (let i = 0; i < x.length; i++) {
    top += (x[i]! - mx) * (y[i]! - my)
    bottom += (x[i]! - mx) ** 2
  }
  return bottom === 0 ? 0 : top / bottom
}

/**
 * Did this marker get stricter or kinder as they went? We average, for each paper,
 * how far its marks sit from the marker's own standard, then test the trend against
 * shuffled orders. Comparing with similar answers removes differences in answer quality.
 */
export function measureDrift(items: { position: number; residual: number }[], shuffles = 2000): Drift {
  const byPaper = new Map<number, number[]>()
  for (const { position, residual } of items) {
    const list = byPaper.get(position)
    if (list) list.push(residual)
    else byPaper.set(position, [residual])
  }
  const points = [...byPaper]
    .map(([position, r]) => ({ position, value: r.reduce((a, b) => a + b, 0) / r.length }))
    .sort((a, b) => a.position - b.position)
  const x = points.map((p) => p.position)
  const y = points.map((p) => p.value)
  if (points.length < 8) {
    return { change: 0, chance: 1, verdict: 'unclear', points, trend: [], papers: points.length }
  }

  const first = x[0]!
  const last = x[x.length - 1]!
  const observed = slope(x, y)
  const random = mulberry32(20261225)
  const shuffled = [...y]
  let asLarge = 0
  for (let s = 0; s < shuffles; s++) {
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1))
      const held = shuffled[i]!
      shuffled[i] = shuffled[j]!
      shuffled[j] = held
    }
    if (Math.abs(slope(x, shuffled)) >= Math.abs(observed) - 1e-12) asLarge++
  }

  const chance = (asLarge + 1) / (shuffles + 1)
  const change = observed * (last - first)
  const my = y.reduce((a, b) => a + b, 0) / y.length
  const mx = x.reduce((a, b) => a + b, 0) / x.length
  const at = (p: number) => my + observed * (p - mx)
  const verdict = chance < 0.05 && Math.abs(change) >= 0.05 ? (change < 0 ? 'stricter' : 'kinder') : 'steady'
  return { change, chance, verdict, points, trend: [first, last].map((p) => ({ position: p, value: at(p) })), papers: points.length }
}
