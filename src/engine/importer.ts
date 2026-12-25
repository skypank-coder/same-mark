import Papa from 'papaparse'
import type { MarkedSet, Row } from './types'

export interface Table {
  headers: string[]
  rows: string[][]
}

export interface Mapping {
  answer: number
  mark: number
  /** -1 when the file has no such column. */
  student: number
  question: number
  max: number
}

export class ImportError extends Error {}

export function readTable(text: string): Table {
  const parsed = Papa.parse<string[]>(text.replace(/^\uFEFF/, '').trim(), { skipEmptyLines: 'greedy' })
  const [head, ...body] = parsed.data
  if (!head || head.length < 2) {
    throw new ImportError('This needs at least two columns: the answers and the marks. Check that the first row holds the column names.')
  }
  if (body.length === 0) throw new ImportError('There is a header row but no answers under it.')
  return { headers: head.map((h) => h.trim()), rows: body.map((r) => head.map((_, i) => (r[i] ?? '').trim())) }
}

/** Reads "3", "3.5", "3 / 5", "3.00 / 5" and "3,5". Returns null when it is not a mark. */
export function readMark(value: string): { mark: number; max: number | null } | null {
  const m = value.trim().match(/^(\d+(?:[.,]\d+)?)\s*(?:\/|out of)?\s*(\d+(?:[.,]\d+)?)?$/i)
  if (!m) return null
  const num = (s: string) => Number(s.replace(',', '.'))
  if (m[2] === undefined) return /\/|out of/i.test(value) ? null : { mark: num(m[1]!), max: null }
  return /\/|out of/i.test(value) ? { mark: num(m[1]!), max: num(m[2]) } : null
}

const HINTS: Record<keyof Mapping, RegExp> = {
  mark: /^(marks?|scores?|grades?|points?|marks? given|marks? awarded|awarded)$|\b(mark|score|grade|points)\b/i,
  answer: /\b(answers?|responses?|text|solution)\b/i,
  student: /\b(student|name|candidate|roll|id|email)\b/i,
  question: /\b(question|item|prompt|q)\b/i,
  max: /\b(max|maximum|out of|total|possible)\b/i,
}

export function guessMapping(table: Table): Mapping {
  const used = new Set<number>()
  const column = (i: number) => table.rows.slice(0, 60).map((r) => r[i] ?? '')
  const share = (i: number) => {
    const values = column(i).filter(Boolean)
    return values.length > 0 ? values.filter((v) => readMark(v)).length / values.length : 0
  }
  const numeric = (i: number) => share(i) > 0.9
  // A column called "Mark" may still hold a few entries such as "absent".
  const mostlyNumeric = (i: number) => share(i) >= 0.5
  const pick = (key: keyof Mapping, ok: (i: number) => boolean) => {
    const i = table.headers.findIndex((h, k) => !used.has(k) && HINTS[key].test(h) && ok(k))
    if (i >= 0) used.add(i)
    return i
  }
  const max = pick('max', numeric)
  let mark = pick('mark', mostlyNumeric)
  let answer = pick('answer', (i) => !numeric(i))
  const student = pick('student', () => true)
  const question = pick('question', () => true)

  const free = table.headers.map((_, i) => i).filter((i) => !used.has(i))
  if (mark < 0) mark = free.find(numeric) ?? free.find(mostlyNumeric) ?? -1
  if (answer < 0) {
    const length = (i: number) => column(i).reduce((a, v) => a + v.length, 0)
    answer = free.filter((i) => i !== mark && !numeric(i)).sort((a, b) => length(b) - length(a))[0] ?? -1
  }
  return { answer, mark, student, question, max }
}

/** Google Forms quizzes export one row per student, with "Question" and "Question [Score]" columns. */
export function readGoogleForm(table: Table): MarkedSet | null {
  const pairs = table.headers.flatMap((h, i) => {
    const m = h.match(/^(.*\S)\s*\[Score\]$/i)
    const answer = m ? table.headers.indexOf(m[1]!) : -1
    return m && answer >= 0 ? [{ question: m[1]!, answer, mark: i }] : []
  })
  if (pairs.length === 0) return null
  const who = table.headers.findIndex((h) => /\b(name|roll|student|email|username)\b/i.test(h))
  const rows: Row[] = []
  const maxMarks: Record<string, number> = {}
  for (const p of pairs) {
    table.rows.forEach((cells, k) => {
      const mark = readMark(cells[p.mark] ?? '')
      if (!mark) return
      if (mark.max) maxMarks[p.question] = mark.max
      rows.push({ index: rows.length, student: (who >= 0 && cells[who]) || `Student ${k + 1}`, question: p.question, answer: cells[p.answer] ?? '', mark: mark.mark })
    })
    maxMarks[p.question] ??= Math.max(1, ...rows.filter((r) => r.question === p.question).map((r) => r.mark))
  }
  return rows.length ? { title: 'Google Forms quiz', rows, maxMarks } : null
}

export function buildSet(table: Table, map: Mapping, title: string, outOf?: number): { set: MarkedSet; unread: number } {
  if (map.answer < 0 || map.mark < 0) throw new ImportError('Choose which column holds the answers and which holds the marks.')
  if (map.answer === map.mark) throw new ImportError('The answers and the marks cannot be the same column.')
  const rows: Row[] = []
  const maxMarks: Record<string, number> = {}
  let unread = 0
  table.rows.forEach((cells, k) => {
    const mark = readMark(cells[map.mark] ?? '')
    if (!mark) {
      unread++
      return
    }
    const question = (map.question >= 0 && cells[map.question]) || 'All answers'
    const max = mark.max ?? (map.max >= 0 ? readMark(cells[map.max] ?? '')?.mark : undefined)
    if (max) maxMarks[question] = Math.max(maxMarks[question] ?? 0, max)
    rows.push({ index: rows.length, student: (map.student >= 0 && cells[map.student]) || `Student ${k + 1}`, question, answer: cells[map.answer] ?? '', mark: mark.mark })
  })
  if (rows.length === 0) throw new ImportError('No marks could be read in that column. Marks should be numbers, such as 3 or 3/5.')
  const highest = Math.max(1, ...rows.map((r) => r.mark))
  for (const q of new Set(rows.map((r) => r.question))) {
    if (outOf) maxMarks[q] = outOf
    maxMarks[q] ??= highest
    const top = Math.max(...rows.filter((r) => r.question === q).map((r) => r.mark))
    if (top > maxMarks[q]!) throw new ImportError(`A mark of ${top} is higher than the maximum of ${maxMarks[q]}. Check what the marks are out of.`)
  }
  return { set: { title, rows, maxMarks }, unread }
}

/** Stops spreadsheet programs from running text that starts like a formula. */
const safeCell = (v: string) => (/^[=+\-@\t\r]/.test(v) && !/^-?\d/.test(v) ? `'${v}` : v)

export function toCsv(rows: Record<string, string | number>[]): string {
  return Papa.unparse(rows.map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, typeof v === 'string' ? safeCell(v) : v]))))
}
