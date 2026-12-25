import { Download, Printer } from 'lucide-react'
import { format, PenMark } from '../components/Pen'
import { Line } from '../components/Script'
import { changesFrom, type Decisions } from '../decisions'
import { toCsv } from '../engine/importer'
import type { Analysis, MarkedSet } from '../engine/types'

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob(['\uFEFF', text], { type: 'text/csv;charset=utf-8' }))
  const a = Object.assign(document.createElement('a'), { href: url, download: name })
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function Record({ set, analysis, decisions, onOpen, onSheet }: { set: MarkedSet; analysis: Analysis; decisions: Decisions; onOpen: (i: number) => void; onSheet: () => void }) {
  const changes = changesFrom(analysis.cases, decisions)
  const kept = analysis.cases.flatMap((c, i) => {
    const d = decisions[c.id]
    return d?.kind === 'different' ? [{ c, i, reason: d.reason }] : []
  })
  const waiting = analysis.cases.filter((c) => !decisions[c.id]).length
  const file = set.title.replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-').toLowerCase() || 'marks'

  const save = () => {
    const now = new Map(changes.map((c) => [c.row.index, c.to]))
    download(
      `${file}-checked.csv`,
      toCsv(set.rows.map((r) => ({ Student: r.student, Question: r.question, Answer: r.answer, Mark: now.get(r.index) ?? r.mark, 'First mark': r.mark, 'Out of': set.maxMarks[r.question]!, Changed: now.has(r.index) ? 'yes' : '' }))),
    )
  }

  return (
    <div className="sheet">
      <Line className="line-head">
        <h1 tabIndex={-1}>{changes.length === 0 ? 'No marks changed' : changes.length === 1 ? 'You changed one mark' : `You changed ${changes.length} marks`}</h1>
        <p className="lede">
          {set.title}, {analysis.compared} answers compared, {analysis.cases.length - waiting} of {analysis.cases.length} looked at again.
          {waiting > 0 && ` ${waiting} still to decide.`}
        </p>
        <div className="actions no-print">
          <button className="button button-main" onClick={save}>
            <Download size={18} aria-hidden="true" /> Download the marks
          </button>
          <button className="button" onClick={() => print()}>
            <Printer size={18} aria-hidden="true" /> Print this record
          </button>
          <button className="text-button" onClick={onSheet}>
            Back to all marks
          </button>
        </div>
      </Line>
      {changes.map(({ row, from, to }) => (
        <Line
          key={row.index}
          className="line-answer"
          mark={
            <>
              <PenMark value={from} label={`First mark ${format(from)}`} />
              <PenMark value={to} ink="second" label={`New mark ${format(to)}`} />
            </>
          }
        >
          <p className="record-who">{row.student}</p>
          <p className="record-question">{row.question}</p>
          <p className="answer">{row.answer || 'No answer was written.'}</p>
        </Line>
      ))}
      {kept.length > 0 && (
        <Line className="line-section">
          <h2>Differences you kept</h2>
          <ul className="kept">
            {kept.map(({ c, i, reason }) => (
              <li key={c.id}>
                <p>
                  {c.row.student} has {format(c.row.mark)}
                  {c.twin && ` and ${c.twin.row.student} has ${format(c.twin.row.mark)}`}, for "{c.row.question}"
                </p>
                <p className="hint">{reason || 'No reason written.'}</p>
                <button className="text-button no-print" onClick={() => onOpen(i)}>
                  Open again
                </button>
              </li>
            ))}
          </ul>
        </Line>
      )}
    </div>
  )
}
