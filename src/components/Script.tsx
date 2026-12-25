import type { ReactNode } from 'react'
import type { Token } from '../engine/compare'

/** One line of the exam paper: number margin, answer, marker's column. */
export function Line({ no, children, mark, className = '' }: { no?: ReactNode; children: ReactNode; mark?: ReactNode; className?: string }) {
  return (
    <div className={`line ${className}`}>
      <div className="line-no">{no}</div>
      <div className="line-body">{children}</div>
      <div className="line-mark">{mark}</div>
    </div>
  )
}

export function Answer({ text, tokens }: { text: string; tokens?: Token[] | null }) {
  if (!text.trim()) return <p className="answer answer-blank">No answer was written.</p>
  return (
    <p className="answer">
      {tokens ? tokens.map((t, i) => (t.shared ? <mark key={i}>{t.text}</mark> : <span key={i}>{t.text}</span>)) : text}
    </p>
  )
}

export function QuestionLine({ question, max, no = 'Q' }: { question: string; max?: number; no?: ReactNode }) {
  return (
    <Line no={<span className="boxed">{no}</span>} className="line-question">
      <p className="question">{question}</p>
      {max !== undefined && <p className="out-of">[{max} {max === 1 ? 'mark' : 'marks'}]</p>}
    </Line>
  )
}
