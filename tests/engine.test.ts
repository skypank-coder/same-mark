import { describe, expect, it } from 'vitest'
import { changesFrom } from '../src/decisions'
import { cautions, markShared } from '../src/engine/compare'
import { measureDrift } from '../src/engine/drift'
import { analyse, expectedMarks as expectFrom, similarities } from '../src/engine/kernel'
import type { MarkedSet } from '../src/engine/types'

const unit = (...v: number[]) => {
  const n = Math.hypot(...v)
  return Float32Array.from(v.map((x) => x / n))
}
const near = (angle: number) => unit(Math.cos(angle), Math.sin(angle), 0)

const expectedMarks = (v: Float32Array[], marks: number[]) =>
  expectFrom(
    similarities(
      v,
      v.map((_, i) => `a longer answer about number ${i}`),
    ),
    marks,
  )

function make(marks: number[], answers?: string[], max = 5): MarkedSet {
  return {
    title: 'T',
    maxMarks: { Q: max },
    rows: marks.map((mark, index) => ({ index, student: `S${index}`, question: 'Q', answer: answers?.[index] ?? `answer number ${'abcdefghijklmnop'[index]}`, mark })),
  }
}

describe('expected marks', () => {
  it('leaves the answer itself out', () => {
    const v = [near(0), near(0.01), near(0.02), near(0.03)]
    const [first] = expectedMarks(v, [0, 1, 1, 1])
    expect(first!.expected).toBeCloseTo(1, 5)
  })
  it('listens to close answers more than distant ones', () => {
    const v = [near(0), near(0.05), near(1.5), near(1.55)]
    expect(expectedMarks(v, [0.5, 1, 0, 0])[0]!.expected).toBeGreaterThan(0.85)
  })
  it('reports no evidence for tiny groups', () => {
    expect(expectedMarks([near(0), near(0.1)], [1, 0]).every((e) => e.evidence === 0)).toBe(true)
  })
})

describe('analyse', () => {
  const close = [0, 0.02, 0.04, 0.06, 0.08, 0.1].map(near)
  it('flags the one low mark among alike answers, once', () => {
    const { cases } = analyse(make([5, 5, 2, 5, 5, 5]), close)
    expect(cases).toHaveLength(1)
    expect(cases[0]!.row.index).toBe(2)
    expect(cases[0]!.twin!.row.mark).toBe(5)
    expect(cases[0]!.expected).toBeGreaterThan(4.5)
  })
  it('stays quiet when marks agree', () => {
    expect(analyse(make([4, 5, 4, 5, 4, 5]), close).cases).toHaveLength(0)
  })
  it('stays quiet when a low mark has no similar answers', () => {
    const v = [...close.slice(0, 5), unit(0, 0, 1)]
    expect(analyse(make([5, 5, 5, 5, 5, 0]), v).cases).toHaveLength(0)
  })
  it('does not pair very short answers that share no word', () => {
    const answers = ['one', 'infinite', 'infinite', 'infinite many', 'infinite', 'infinite']
    expect(analyse(make([0, 5, 5, 5, 5, 5], answers), close).cases).toHaveLength(0)
  })
  it('always reports identical wording with different marks', () => {
    const answers = ['It stores data.', 'it stores data', 'x one', 'y two', 'z three', 'w four']
    const v = [near(0), near(0), ...[0.5, 0.9, 1.2, 1.5].map(near)]
    const { cases } = analyse(make([5, 4, 3, 2, 1, 0], answers), v)
    expect(cases.some((c) => c.kind === 'identical' && c.row.index <= 1)).toBe(true)
  })
  it('reports a blank answer that has marks, and never embeds it', () => {
    const set = make([5, 5, 5, 5, 5, 3], ['a1', 'b2', 'c3', 'd4', 'e5', '  -- '])
    const { cases } = analyse(set, [...close.slice(0, 5), null])
    expect(cases.map((c) => c.kind)).toEqual(['blank'])
  })
  it('skips questions with too few answers', () => {
    const r = analyse(make([5, 0, 5]), close.slice(0, 3))
    expect(r.cases).toHaveLength(0)
    expect(r.skipped).toBe(3)
  })
  it('does not depend on the marking scale', () => {
    const five = analyse(make([5, 5, 2, 5, 5, 5]), close).cases[0]!
    const twenty = analyse(make([20, 20, 8, 20, 20, 20], undefined, 20), close).cases[0]!
    expect(twenty.gap).toBeCloseTo(five.gap, 6)
  })
})

describe('drift', () => {
  const wobble = (seed: number) => {
    let s = seed
    return () => ((s = (s * 16807) % 2147483647) / 2147483647 - 0.5) * 0.3
  }
  const pile = (seed: number, slope: number) => {
    const w = wobble(seed)
    return Array.from({ length: 30 }, (_, i) => Array.from({ length: 7 }, () => ({ position: i + 1, residual: w() - (slope * i) / 29 }))).flat()
  }
  it('finds a marker who got stricter', () => {
    const d = measureDrift(pile(11, 0.2))
    expect(d.verdict).toBe('stricter')
    expect(d.change).toBeLessThan(-0.12)
  })
  it('finds a marker who got kinder', () => {
    expect(measureDrift(pile(12, -0.2)).verdict).toBe('kinder')
  })
  it('rarely accuses a steady marker', () => {
    const accused = Array.from({ length: 60 }, (_, i) => measureDrift(pile(100 + i * 7919, 0), 400)).filter((d) => d.verdict !== 'steady').length
    expect(accused).toBeLessThanOrEqual(7)
  })
  it('will not judge a handful of papers', () => {
    expect(measureDrift([{ position: 1, residual: 0.5 }]).verdict).toBe('unclear')
  })
})

describe('comparing two answers', () => {
  it('warns about order', () => {
    expect(cautions('log n, n squared, n cubed, n factorial', 'n factorial, n cubed, n squared, log n')).toContain('order')
  })
  it('warns about negation and numbers', () => {
    expect(cautions('Arrays can be resized', 'Arrays cannot be resized')).toContain('negation')
    expect(cautions('It takes 3 steps', 'It takes 4 steps')).toContain('numbers')
  })
  it('stays quiet for a plain paraphrase', () => {
    expect(cautions('A variable is a location in memory that stores a value', 'A place in memory where a value can be stored')).toEqual([])
  })
  it('rebuilds the text exactly', () => {
    const text = "It's a block of memory, isn't it?  Yes."
    expect(markShared(text, 'memory blocks').map((t) => t.text).join('')).toBe(text)
  })
  it('matches word forms and skips common words', () => {
    const shared = markShared('It stores the values', 'a stored value in the box').filter((t) => t.shared).map((t) => t.text)
    expect(shared).toEqual(['stores', 'values'])
  })
})

describe('decisions', () => {
  it('changes only the mark that differs, and undo restores it', () => {
    const { cases } = analyse(make([5, 5, 2, 5, 5, 5]), [0, 0.02, 0.04, 0.06, 0.08, 0.1].map(near))
    const id = cases[0]!.id
    expect(changesFrom(cases, { [id]: { kind: 'same', mark: 5 } })).toMatchObject([{ from: 2, to: 5 }])
    expect(changesFrom(cases, { [id]: { kind: 'different', reason: '' } })).toEqual([])
    expect(changesFrom(cases, {})).toEqual([])
  })
})
