import type { Analysis, Case, MarkedSet, Row, Twin } from './types'
import { keyWords } from './compare'
import { CONFIG } from './config'

/** Vectors are unit length, so the dot product is the cosine similarity. */
export function dot(a: Float32Array, b: Float32Array): number {
  let sum = 0
  for (let i = 0; i < a.length; i++) sum += a[i]! * b[i]!
  return sum
}

export const isBlank = (text: string) => !/[\p{L}\p{N}]/u.test(text)

const normalise = (text: string) =>
  text.toLowerCase().replace(/[^\p{L}\p{N}\s]+/gu, ' ').replace(/\s+/g, ' ').trim()

/** Similarity for every pair of answers to one question. Very short answers must share a word. */
export function similarities(vectors: Float32Array[], answers: string[]): Float32Array[] {
  const short = answers.map((a) => (a.trim().split(/\s+/).length <= CONFIG.shortWords ? new Set(keyWords(a)) : null))
  return vectors.map((v, i) =>
    Float32Array.from(vectors, (w, j) => {
      const a = short[i]
      const b = short[j]
      if (i !== j && a && b && normalise(answers[i]!) !== normalise(answers[j]!) && ![...a].some((x) => b.has(x))) return 0
      return dot(v, w)
    }),
  )
}

export interface Expectation {
  expected: number
  evidence: number
}

/**
 * Leave-one-out kernel regression over one question. For each answer: going by
 * this marker's own marks on the most similar answers, what would they give it?
 * Mirrors research/kernel.py.
 */
export function expectedMarks(
  similarity: Float32Array[],
  marks: number[],
  sharpness = CONFIG.sharpness,
  prior = CONFIG.prior,
): Expectation[] {
  const n = marks.length
  if (n < 3) return marks.map((m) => ({ expected: m, evidence: 0 }))
  const sum = marks.reduce((a, b) => a + b, 0)
  return marks.map((mark, i) => {
    let weighted = 0
    let total = 0
    for (let j = 0; j < n; j++) {
      if (j === i) continue
      const w = Math.exp((similarity[i]![j]! - 1) * sharpness)
      weighted += w * marks[j]!
      total += w
    }
    const rest = (sum - mark) / (n - 1)
    return { expected: (weighted + prior * rest) / (total + prior), evidence: total }
  })
}

export function groupByQuestion(rows: Row[]): Map<string, Row[]> {
  const groups = new Map<string, Row[]>()
  for (const row of rows) {
    const list = groups.get(row.question)
    if (list) list.push(row)
    else groups.set(row.question, [row])
  }
  return groups
}

export function analyse(set: MarkedSet, vectors: (Float32Array | null)[]): Analysis {
  const residuals: (number | null)[] = set.rows.map(() => null)
  const cases: Case[] = []
  let compared = 0
  let skipped = 0

  for (const [question, all] of groupByQuestion(set.rows)) {
    const max = set.maxMarks[question] ?? 1

    for (const row of all) {
      if (isBlank(row.answer) && row.mark > 0) {
        cases.push({ id: `blank-${row.index}`, kind: 'blank', row, expected: 0, twin: null, neighbours: [], support: 0, gap: row.mark / max })
      }
    }

    const rows = all.filter((r) => !isBlank(r.answer) && vectors[r.index])
    if (rows.length < CONFIG.minAnswers) {
      skipped += rows.length
      continue
    }
    compared += rows.length

    const sims = similarities(
      rows.map((r) => vectors[r.index]!),
      rows.map((r) => r.answer),
    )
    const scaled = rows.map((r) => r.mark / max)
    const expected = expectedMarks(sims, scaled)

    rows.forEach((row, i) => {
      const e = expected[i]!
      const mark = scaled[i]!
      if (e.evidence >= CONFIG.minEvidence) residuals[row.index] = mark - e.expected

      const neighbours: Twin[] = rows
        .map((other, j) => ({ row: other, similarity: j === i ? -1 : sims[i]![j]! }))
        .filter((t) => t.similarity > 0)
        .sort((a, b) => b.similarity - a.similarity)
      const gapTo = (t: Twin) => (t.row.mark - row.mark) / max

      const self = normalise(row.answer)
      const identical = neighbours.find((t) => normalise(t.row.answer) === self && t.row.mark !== row.mark)
      const diff = e.expected - mark
      const differs = (t: Twin) => t.similarity >= CONFIG.minTwin && Math.sign(gapTo(t)) === Math.sign(diff) && Math.abs(gapTo(t)) >= CONFIG.minGap - 1e-9
      const closest = neighbours.slice(0, CONFIG.closest)
      const support = closest.filter(differs).length
      const isOutlier = Math.abs(diff) >= CONFIG.minGap && e.evidence >= CONFIG.minEvidence && support >= CONFIG.support
      if (!isOutlier && !identical) return

      const twin = identical ?? closest.find(differs)
      if (!twin) return

      cases.push({
        id: `case-${row.index}`,
        kind: identical ? 'identical' : 'outlier',
        row,
        expected: e.expected * max,
        twin,
        neighbours: closest,
        support,
        gap: identical ? Math.abs(gapTo(identical)) : Math.abs(diff),
      })
    })
  }

  return { cases: dedupe(cases).sort((a, b) => b.gap - a.gap), residuals, compared, skipped }
}

/** When both halves of a pair are flagged, keep the one further from this marker's usual standard. */
function dedupe(cases: Case[]): Case[] {
  const byRow = new Map(cases.map((c) => [c.row.index, c]))
  return cases.filter((c) => {
    const other = c.twin && byRow.get(c.twin.row.index)
    if (!other || other.twin?.row.index !== c.row.index) return true
    const mine = Math.abs(c.expected - c.row.mark)
    const theirs = Math.abs(other.expected - other.row.mark)
    return mine > theirs || (mine === theirs && c.row.index < other.row.index)
  })
}
