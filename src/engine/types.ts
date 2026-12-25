export interface Row {
  /** Position in the marker's file, starting at 0. */
  index: number
  student: string
  question: string
  answer: string
  mark: number
}

export interface MarkedSet {
  title: string
  rows: Row[]
  /** Highest possible mark for each question. */
  maxMarks: Record<string, number>
  /** Note shown to the user, for example that a sample is simulated. */
  note?: string
}

export interface Twin {
  row: Row
  similarity: number
}

export type CaseKind = 'outlier' | 'identical' | 'blank'

export interface Case {
  id: string
  kind: CaseKind
  row: Row
  /** What this marker normally gives answers like this one. */
  expected: number
  /** The single closest answer that received a clearly different mark. */
  twin: Twin | null
  /** Closest answers to the same question, nearest first. */
  neighbours: Twin[]
  /** How many of the closest answers got a clearly different mark. */
  support: number
  /** Size of the gap as a share of the question's maximum. */
  gap: number
}

export interface Analysis {
  cases: Case[]
  /** Mark minus expected mark, as a share of the maximum. Null when there is too little evidence. */
  residuals: (number | null)[]
  compared: number
  skipped: number
}
