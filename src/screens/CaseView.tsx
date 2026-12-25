import { ChevronLeft, ChevronRight, Info } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { format, PenMark } from '../components/Pen'
import { Answer, Line, QuestionLine } from '../components/Script'
import type { Decision, Decisions } from '../decisions'
import { CAUTION_TEXT, cautions, markShared } from '../engine/compare'
import type { Case, MarkedSet } from '../engine/types'

interface Props {
  set: MarkedSet
  cases: Case[]
  at: number
  decisions: Decisions
  onDecide: (id: string, d: Decision | null) => void
  onMove: (at: number) => void
  onSheet: () => void
  onRecord: () => void
}

export function CaseView({ set, cases, at, decisions, onDecide, onMove, onSheet, onRecord }: Props) {
  const c = cases[at]!
  const decision = decisions[c.id]
  const max = set.maxMarks[c.row.question]!
  const [choice, setChoice] = useState<'same' | 'different' | null>(decision ? (decision.kind === 'same' ? 'same' : 'different') : null)
  const [mark, setMark] = useState(decision?.kind === 'same' ? format(decision.mark) : '')
  const [reason, setReason] = useState(decision?.kind === 'different' ? decision.reason : '')
  const after = useRef<HTMLDivElement>(null)

  // File order, so the layout gives no hint about which mark was lower.
  const pair = useMemo(() => (c.twin ? [c.row, c.twin.row].sort((a, b) => a.index - b.index) : [c.row]), [c])
  const [first, second] = pair
  const warnings = useMemo(() => (second ? cautions(first!.answer, second.answer) : []), [first, second])
  const nearest = c.neighbours.slice(0, 5)
  const open = choice !== null || c.kind === 'blank'
  const typed = Number(mark)
  const valid = mark.trim() !== '' && Number.isFinite(typed) && typed >= 0 && typed <= max
  const left = cases.filter((k) => !decisions[k.id]).length
  const following = cases.findIndex((k, i) => i > at && !decisions[k.id])
  const next = following >= 0 ? following : cases.findIndex((k, i) => i !== at && !decisions[k.id])

  useEffect(() => {
    if (choice && !decision) after.current?.focus({ preventScroll: true })
  }, [choice, decision])

  useEffect(() => {
    const press = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || /input|textarea|select/i.test((e.target as HTMLElement).tagName)) return
      if (!open && e.key.toLowerCase() === 's') setChoice('same')
      else if (!open && e.key.toLowerCase() === 'd') setChoice('different')
      else if (e.key === 'ArrowRight' && at < cases.length - 1) onMove(at + 1)
      else if (e.key === 'ArrowLeft' && at > 0) onMove(at - 1)
    }
    addEventListener('keydown', press)
    return () => removeEventListener('keydown', press)
  }, [at, cases.length, onMove, open])

  const save = (d: Decision) => {
    onDecide(c.id, d)
    if (next >= 0) onMove(next)
    else onRecord()
  }

  return (
    <div className="case">
      <div className="case-bar">
        <button className="text-button" onClick={onSheet}>
          All marks
        </button>
        <p aria-live="polite">
          {at + 1} of {cases.length}
          <span className="quiet">{left === 0 ? ', all decided' : `, ${left} to decide`}</span>
        </p>
        <div className="case-steps">
          <button className="icon-button" onClick={() => onMove(at - 1)} disabled={at === 0} aria-label="Previous">
            <ChevronLeft size={20} aria-hidden="true" />
          </button>
          <button className="icon-button" onClick={() => onMove(at + 1)} disabled={at === cases.length - 1} aria-label="Next">
            <ChevronRight size={20} aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="sheet">
        <Line className="line-head" mark={<span className="column-title">For marker's use</span>}>
          <h1 tabIndex={-1}>{c.kind === 'blank' ? 'This blank answer has marks' : 'Same mark, or different?'}</h1>
          {c.kind !== 'blank' && <p className="lede">{open ? 'Names stay hidden until you see the record.' : 'Your marks and the names are hidden, so you can judge the answers alone.'}</p>}
        </Line>
        <QuestionLine question={c.row.question} max={max} />
        {pair.map((row, i) => {
          const other = pair[1 - i]
          const changed = decision?.kind === 'same' && decision.mark !== row.mark
          return (
            <Line
              key={row.index}
              no={pair.length > 1 ? <span className="boxed">{'AB'[i]}</span> : null}
              className="line-answer"
              mark={
                open ? (
                  <>
                    <PenMark value={row.mark} max={max} ring={row.index === c.row.index} label={`You gave ${format(row.mark)} out of ${max}`} />
                    {changed && <PenMark value={decision.mark} max={max} ink="second" label={`Changed to ${format(decision.mark)}`} />}
                  </>
                ) : (
                  <span className="mark-box" aria-label="Mark hidden" role="img" />
                )
              }
            >
              <Answer text={row.answer} tokens={other ? markShared(row.answer, other.answer) : null} />
            </Line>
          )
        })}

        {warnings.length > 0 && (
          <Line no={<Info size={20} aria-hidden="true" className="note-icon" />} className="line-note">
            {warnings.map((w) => (
              <p key={w}>{CAUTION_TEXT[w]}</p>
            ))}
          </Line>
        )}

        <Line className="line-action">
          {!open && (
            <div className="actions">
              <button className="button" onClick={() => setChoice('same')}>
                Same mark <kbd>S</kbd>
              </button>
              <button className="button" onClick={() => setChoice('different')}>
                Different marks <kbd>D</kbd>
              </button>
            </div>
          )}

          {open && (
            <div className="verdict" ref={after} tabIndex={-1}>
              {c.kind === 'blank' ? (
                <p className="verdict-lead">You gave {format(c.row.mark)} out of {max}, but nothing is written here.</p>
              ) : (
                <>
                  <p className="verdict-lead">
                    You gave {format(first!.mark)} to A and {format(second!.mark)} to B.
                  </p>
                  <div className="nearest">
                    <p>The {nearest.length} answers most like {c.row === first ? 'A' : 'B'} got:</p>
                    <ul>
                      {nearest.map((n) => (
                        <li key={n.row.index} title={n.row.answer}>
                          {format(n.row.mark)}
                        </li>
                      ))}
                    </ul>
                  </div>
                </>
              )}

              {choice === 'different' && c.kind !== 'blank' ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault()
                    save({ kind: 'different', reason: reason.trim() })
                  }}
                >
                  <div className="field">
                    <label htmlFor="reason">What earns the higher mark? (optional, kept in your record)</label>
                    <input id="reason" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} />
                  </div>
                  <div className="actions">
                    <button className="button button-main">Keep both marks</button>
                    <button type="button" className="text-button" onClick={() => setChoice('same')}>
                      They should match after all
                    </button>
                  </div>
                </form>
              ) : (
                <form
                  onSubmit={(e) => {
                    e.preventDefault()
                    if (valid) save({ kind: 'same', mark: typed })
                  }}
                >
                  <fieldset>
                    <legend>{c.kind === 'blank' ? 'What should it get?' : 'Which mark is fair for both?'}</legend>
                    <div className="choices">
                      {[...new Set(c.kind === 'blank' ? [0, c.row.mark] : pair.map((r) => r.mark))]
                        .sort((a, b) => b - a)
                        .map((m) => (
                          <button type="button" key={m} className="choice" aria-pressed={mark === format(m)} onClick={() => setMark(format(m))}>
                            {format(m)}
                          </button>
                        ))}
                      <label className="other">
                        Another mark
                        <input inputMode="decimal" value={mark} onChange={(e) => setMark(e.target.value)} aria-invalid={mark.trim() !== '' && !valid} />
                      </label>
                    </div>
                    {mark.trim() !== '' && !valid && (
                      <p className="problem" role="alert">
                        Enter a mark from 0 to {max}.
                      </p>
                    )}
                  </fieldset>
                  <div className="actions">
                    <button className="button button-main" disabled={!valid}>
                      Save this mark
                    </button>
                    {c.kind !== 'blank' && (
                      <button type="button" className="text-button" onClick={() => setChoice('different')}>
                        The difference is fair
                      </button>
                    )}
                  </div>
                </form>
              )}
              {decision && (
                <button
                  className="text-button undo"
                  onClick={() => {
                    onDecide(c.id, null)
                    setChoice(null)
                    setMark('')
                    setReason('')
                  }}
                >
                  Undo this decision
                </button>
              )}
            </div>
          )}
        </Line>
      </div>
    </div>
  )
}
