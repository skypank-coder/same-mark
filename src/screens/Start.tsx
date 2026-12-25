import { useRef, useState } from 'react'
import { Answer, Line, QuestionLine } from '../components/Script'
import { PenMark } from '../components/Pen'
import pair from '../data/opening.json'

type Guess = 'same' | 'different'

export function Start({ onLoad, onSample }: { onLoad: () => void; onSample: () => void }) {
  const [guess, setGuess] = useState<Guess | null>(null)
  const verdict = useRef<HTMLDivElement>(null)

  const answer = (g: Guess) => {
    setGuess(g)
    requestAnimationFrame(() => verdict.current?.focus({ preventScroll: true }))
  }

  return (
    <>
      <div className="sheet">
        <Line className="line-head" mark={<span className="column-title">For marker's use</span>}>
          <h1 tabIndex={-1}>Would you give these two answers the same mark?</h1>
          <p className="lede">Second Marker finds answers in a class that say the same thing but got different marks. Try one yourself.</p>
        </Line>
        <QuestionLine question={pair.question} max={pair.max} />
        {(['a', 'b'] as const).map((key) => (
          <Line
            key={key}
            no={<span className="boxed">{key.toUpperCase()}</span>}
            className="line-answer"
            mark={guess ? <PenMark value={pair[key].mark} max={pair.max} ring={pair[key].low} label={`The marker gave ${pair[key].mark} out of ${pair.max}`} /> : <span className="mark-box" aria-hidden="true" />}
          >
            <Answer text={pair[key].text} />
          </Line>
        ))}
        <Line className="line-action">
          {guess === null ? (
            <div className="actions">
              <button className="button" onClick={() => answer('same')}>
                Same mark
              </button>
              <button className="button" onClick={() => answer('different')}>
                Different marks
              </button>
            </div>
          ) : (
            <div className="verdict" ref={verdict} tabIndex={-1}>
              <p className="verdict-lead">
                {guess === 'same' ? 'A second marker agreed with you. ' : 'It is a close call, and a second marker saw it the other way. '}
                The first marker gave {pair.a.mark} and {pair.b.mark}.
              </p>
              <p>
                These are real answers from the same class. The first marker was the course's teaching assistant. Another person marked both answers separately and gave them {pair.a.second} and {pair.b.second}. Second Marker finds pairs like this in your own
                marking, while there is still time to fix them.
              </p>
              <div className="actions">
                <button className="button button-main" onClick={onSample}>
                  Check this whole class
                </button>
                <button className="button" onClick={onLoad}>
                  Check my own marking
                </button>
              </div>
            </div>
          )}
        </Line>
      </div>

      <section className="aside" aria-labelledby="why">
        <h2 id="why">Marking a pile of papers changes the marker</h2>
        <p>
          A draft study of more than 30 million grades at one university found that students with surnames from U to Z got about 0.6 points less out of 100 than students from A to E. Work is usually sorted by name, so theirs is marked last.{' '}
          <a href="https://hechingerreport.org/proof-points-last-name-skew-grades/">Read about the study</a>. For big exams, a second person often checks the marking. A teacher with one class usually has nobody.
        </p>
        <p>
          Second Marker checks the marking. It never marks a student. It points to answers that read alike but got different marks, and you decide what is fair.
        </p>
      </section>
    </>
  )
}
