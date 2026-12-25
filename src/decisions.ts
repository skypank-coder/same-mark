import type { Case, MarkedSet } from './engine/types'

export type Decision =
  /** The marker agreed the two answers deserve one mark, and chose it. */
  | { kind: 'same'; mark: number }
  /** The marker says the difference is fair. */
  | { kind: 'different'; reason: string }

export type Decisions = Record<string, Decision>

export interface Change {
  row: MarkedSet['rows'][number]
  from: number
  to: number
}

/** Marks after every decision so far. Later cases win if two touch the same answer. */
export function changesFrom(cases: Case[], decisions: Decisions): Change[] {
  const changes = new Map<number, Change>()
  for (const c of cases) {
    const d = decisions[c.id]
    if (d?.kind !== 'same') continue
    for (const row of [c.row, ...(c.twin ? [c.twin.row] : [])]) {
      if (row.mark === d.mark) changes.delete(row.index)
      else changes.set(row.index, { row, from: row.mark, to: d.mark })
    }
  }
  return [...changes.values()].sort((a, b) => a.row.index - b.row.index)
}
