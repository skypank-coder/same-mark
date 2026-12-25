import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { analyse } from '../src/engine/kernel'
import type { MarkedSet } from '../src/engine/types'
import expected from './expected-flags.json'

/** The numbers we publish come from the Python engine, so the browser engine has to match it. */
describe.each(['class', 'tired'] as const)('the %s sample', (id) => {
  const file = JSON.parse(readFileSync(`public/samples/${id}.json`, 'utf8'))
  const set: MarkedSet = {
    title: id,
    rows: file.rows.map(([student, q, answer, mark]: [string, number, string, number], index: number) => ({ index, student, question: file.questions[q].text, answer, mark })),
    maxMarks: Object.fromEntries(file.questions.map((q: { text: string; max: number }) => [q.text, q.max])),
  }
  const buffer = readFileSync(`public/samples/${id}.vec`)
  const bytes = new Int8Array(buffer.buffer, buffer.byteOffset, buffer.length)
  const vectors = set.rows.map((_, i) => {
    const v = Float32Array.from(bytes.subarray(i * 384, (i + 1) * 384))
    const n = Math.hypot(...v)
    return v.map((x) => x / n)
  })

  it('has no damaged characters', () => expect(JSON.stringify(file)).not.toContain('\uFFFD'))
  it('has one vector for every row', () => expect(bytes.length).toBe(set.rows.length * 384))
  it('flags the same marks as the Python engine', () => {
    const { cases } = analyse(set, vectors)
    const flagged = cases.filter((c) => c.kind === 'outlier').map((c) => c.row.index).sort((a, b) => a - b)
    expect(flagged).toEqual(expected[id])
    expect(cases.every((c) => c.kind !== 'outlier' || c.support >= 4)).toBe(true)
  })
})
