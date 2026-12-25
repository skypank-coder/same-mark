import { describe, expect, it } from 'vitest'
import { buildSet, guessMapping, readGoogleForm, readMark, readTable, toCsv } from '../src/engine/importer'

describe('reading marks', () => {
  it.each([
    ['3', 3, null],
    ['3.5', 3.5, null],
    ['3,5', 3.5, null],
    ['3 / 5', 3, 5],
    ['3.00 / 5', 3, 5],
    ['4 out of 10', 4, 10],
  ])('reads %s', (text, mark, max) => expect(readMark(text)).toEqual({ mark, max }))
  it.each(['', 'absent', '3 5', 'A+', '5 marks for effort'])('refuses %s', (text) => expect(readMark(text)).toBeNull())
})

describe('files', () => {
  it('guesses the columns of a simple file', () => {
    const t = readTable('Name,Question,Response,Score\nAsha,Q1,"A box, for data",4\nBen,Q1,A place,2')
    expect(guessMapping(t)).toEqual({ student: 0, question: 1, answer: 2, mark: 3, max: -1 })
    const { set } = buildSet(t, guessMapping(t), 'T', 5)
    expect(set.rows[0]).toMatchObject({ student: 'Asha', answer: 'A box, for data', mark: 4 })
    expect(set.maxMarks).toEqual({ Q1: 5 })
  })
  it('reads cells pasted from a spreadsheet', () => {
    const t = readTable('Answer\tMark\nA place in memory\t5\nNo idea\t0')
    expect(guessMapping(t)).toMatchObject({ answer: 0, mark: 1 })
  })
  it('reads a Google Forms quiz, one row per student', () => {
    const t = readTable('Timestamp,Name,Total score,What is a variable?,What is a variable? [Score],What is a variable? [Feedback]\n1/2,Asha,3.00 / 5,A box,3.00 / 5,ok\n1/2,Ben,5.00 / 5,A named place,5.00 / 5,')
    const set = readGoogleForm(t)!
    expect(set.rows.map((r) => [r.student, r.answer, r.mark])).toEqual([['Asha', 'A box', 3], ['Ben', 'A named place', 5]])
    expect(set.maxMarks).toEqual({ 'What is a variable?': 5 })
  })
  it('explains what is wrong', () => {
    expect(() => readTable('just one column\nx')).toThrow(/two columns/)
    expect(() => readTable('Answer,Mark')).toThrow(/no answers/)
    const t = readTable('Answer,Mark\nx,good\ny,bad')
    expect(() => buildSet(t, { answer: 0, mark: 1, student: -1, question: -1, max: -1 }, 'T')).toThrow(/No marks could be read/)
    const u = readTable('Answer,Mark\nx,9\ny,2')
    expect(() => buildSet(u, guessMapping(u), 'T', 5)).toThrow(/higher than the maximum/)
  })
  it('finds the marks column when some students were absent', () => {
    const t = readTable('Name,Answer,Mark\nA,one thing,3\nB,,absent\nC,another thing,4\nD,,absent')
    expect(guessMapping(t)).toMatchObject({ student: 0, answer: 1, mark: 2 })
  })
  it('counts rows it could not read', () => {
    const t = readTable('Answer,Mark\nx,3\ny,absent')
    expect(buildSet(t, { answer: 0, mark: 1, student: -1, question: -1, max: -1 }, 'T').unread).toBe(1)
  })
  it('keeps answers that look like formulas from running in a spreadsheet', () => {
    expect(toCsv([{ Answer: '=1+1', Mark: 3 }])).toContain("'=1+1")
    expect(toCsv([{ Answer: '-5 degrees', Mark: 3 }])).toContain('-5 degrees')
  })
})
