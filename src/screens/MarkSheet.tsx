import { useMemo } from 'react'
import { DriftChart, driftSentence } from '../components/DriftChart'
import { format, Ring } from '../components/Pen'
import { Line } from '../components/Script'
import type { Decisions } from '../decisions'
import { measureDrift } from '../engine/drift'
import { groupByQuestion } from '../engine/kernel'
import type { Analysis, MarkedSet } from '../engine/types'

export function MarkSheet({ set, analysis, decisions, notice, onOpen, onRecord }: { set: MarkedSet; analysis: Analysis; decisions: Decisions; notice: string | null; onOpen: (i: number) => void; onRecord: () => void }) {
  const groups = useMemo(() => [...groupByQuestion(set.rows)], [set])
  const caseAt = useMemo(() => new Map(analysis.cases.map((c, i) => [c.row.index, i])), [analysis])
  const drift = useMemo(() => {
    const items = groups.flatMap(([, rows]) => rows.flatMap((r, i) => (analysis.residuals[r.index] === null || analysis.residuals[r.index] === undefined ? [] : [{ position: i + 1, residual: analysis.residuals[r.index]! }])))
    return measureDrift(items)
  }, [groups, analysis])

  const n = analysis.cases.length
  const done = analysis.cases.filter((c) => decisions[c.id]).length
  const next = analysis.cases.findIndex((c) => !decisions[c.id])

  return (
    <div className="sheet">
      <Line className="line-head">
        <h1 tabIndex={-1}>{n === 0 ? 'Your marking looks consistent' : n === 1 ? 'One mark needs a second look' : `${n} marks need a second look`}</h1>
        <p className="lede">
          {analysis.compared} answers compared.{' '}
          {n === 0 ? 'No answers read alike but got clearly different marks.' : done === n ? 'You have looked at all of them.' : 'Each one is out of line with the marks you gave to similar answers.'}
        </p>
        {notice && <p className="hint">{notice}</p>}
        {analysis.skipped > 0 && <p className="hint">{analysis.skipped} {analysis.skipped === 1 ? 'answer was' : 'answers were'} left out, because the question has fewer than 6 written answers to compare.</p>}
        {n > 0 && (
          <div className="actions">
            {done < n && (
              <button className="button button-main" onClick={() => onOpen(next)}>
                {done === 0 ? 'Start the second look' : `Carry on, ${n - done} left`}
              </button>
            )}
            {done > 0 && (
              <button className={done === n ? 'button button-main' : 'button'} onClick={onRecord}>
                See the record
              </button>
            )}
          </div>
        )}
        {set.note && <p className="hint note">{set.note}</p>}
      </Line>

      <Line className="line-section">
        <h2>Every mark you gave</h2>
        {n > 0 && <p className="hint">Marks ringed in green are the ones to look at. Choose any of them to open it.</p>}
      </Line>
      {groups.map(([question, rows], qi) => (
        <Line key={question} no={<span className="boxed">{qi + 1}</span>} className="line-grid" mark={<span className="average">{average(rows.map((r) => r.mark))}</span>}>
          <p className="grid-question">{question}</p>
          <ol className="marks" aria-label={`Marks for question ${qi + 1}`}>
            {rows.map((r) => {
              const at = caseAt.get(r.index)
              if (at === undefined)
                return (
                  <li key={r.index} className="cell">
                    {format(r.mark)}
                  </li>
                )
              const decided = Boolean(decisions[analysis.cases[at]!.id])
              return (
                <li key={r.index} className="cell">
                  <button className={`flag ${decided ? 'flag-done' : ''}`} onClick={() => onOpen(at)} aria-label={`Mark of ${format(r.mark)}, ${decided ? 'already looked at' : 'needs a second look'}`}>
                    {format(r.mark)}
                    <Ring />
                  </button>
                </li>
              )
            })}
          </ol>
        </Line>
      ))}

      <Line className="line-section">
        <h2>Did you get stricter as you went?</h2>
        <p>{driftSentence(drift)}</p>
        {drift.trend.length > 0 && <DriftChart drift={drift} />}
      </Line>
    </div>
  )
}

const average = (marks: number[]) => `${(marks.reduce((a, b) => a + b, 0) / marks.length).toFixed(1)} average`
