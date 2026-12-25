import { FileText, Upload } from 'lucide-react'
import { useId, useRef, useState } from 'react'
import { Line } from '../components/Script'
import { buildSet, guessMapping, readGoogleForm, readTable, type Mapping, type Table } from '../engine/importer'
import type { MarkedSet } from '../engine/types'
import { SAMPLES } from '../samples'

const LIMIT = 3000
const count = (n: number, thing: string) => `${n} ${thing}${n === 1 ? '' : 's'}`

export function Load({ onReady, onSample }: { onReady: (set: MarkedSet) => void; onSample: (id: string) => void }) {
  const [table, setTable] = useState<Table | null>(null)
  const [form, setForm] = useState<MarkedSet | null>(null)
  const [map, setMap] = useState<Mapping | null>(null)
  const [title, setTitle] = useState('Your class')
  const [outOf, setOutOf] = useState('')
  const [text, setText] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [over, setOver] = useState(false)
  const file = useRef<HTMLInputElement>(null)
  const ids = useId()

  const read = (raw: string, name: string) => {
    setError(null)
    try {
      const t = readTable(raw)
      if (t.rows.length > LIMIT) throw new Error(`This file has ${t.rows.length} rows. Please split it into files of ${LIMIT} rows or fewer.`)
      setTable(t)
      setTitle(name)
      setForm(readGoogleForm(t))
      setMap(guessMapping(t))
    } catch (e) {
      setTable(null)
      setError(e instanceof Error ? e.message : 'That could not be read.')
    }
  }

  const open = async (f: File | undefined) => {
    if (!f) return
    if (/\.(xlsx?|ods|numbers)$/i.test(f.name)) return setError('That is a spreadsheet file. In your spreadsheet choose File, then Download or Save as, then CSV. You can also copy the cells and paste them below.')
    if (f.size > 8_000_000) return setError('That file is larger than 8 MB. Please keep only the answers and marks.')
    read(await f.text(), f.name.replace(/\.[^.]+$/, ''))
  }

  const submit = () => {
    setError(null)
    try {
      if (form) return onReady({ ...form, title })
      const limit = outOf.trim() ? Number(outOf) : undefined
      if (limit !== undefined && !(limit > 0)) throw new Error('What the marks are out of should be a number above 0.')
      const { set, unread } = buildSet(table!, map!, title, limit)
      if (unread > 0) set.note = `${unread} ${unread === 1 ? 'row was' : 'rows were'} left out, because the mark was missing or not a number.`
      onReady(set)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Those marks could not be read.')
    }
  }

  const choose = (key: keyof Mapping, label: string, optional: string | null) => (
    <div className="field">
      <label htmlFor={ids + key}>{label}</label>
      <select id={ids + key} value={map![key]} onChange={(e) => setMap({ ...map!, [key]: Number(e.target.value) })}>
        {optional !== null ? <option value={-1}>{optional}</option> : map![key] < 0 && <option value={-1}>Choose a column</option>}
        {table!.headers.map((h, i) => (
          <option key={i} value={i}>
            {h || `Column ${i + 1}`}
          </option>
        ))}
      </select>
    </div>
  )

  if (table && map) {
    return (
      <div className="sheet">
        <Line className="line-head">
          <h1 tabIndex={-1}>{form ? 'This looks like a Google Forms quiz' : 'Are these the right columns?'}</h1>
          <p className="lede">
            {form ? `It has ${count(new Set(form.rows.map((r) => r.question)).size, 'question')} and ${count(form.rows.length, 'marked answer')}.` : `${count(table.rows.length, 'row')} from ${title}. Check the columns, then start.`}
          </p>
        </Line>
        {!form && (
          <Line>
            <div className="fields">
              {choose('answer', 'Student answers', null)}
              {choose('mark', 'Marks you gave', null)}
              {choose('question', 'Question', 'All one question')}
              {choose('student', 'Student', 'No names')}
              <div className="field">
                <label htmlFor={ids + 'out'}>Marks are out of</label>
                <input id={ids + 'out'} inputMode="decimal" value={outOf} onChange={(e) => setOutOf(e.target.value)} placeholder="Highest mark in the file" />
              </div>
            </div>
            <div className="table-wrap" tabIndex={0} role="region" aria-label="First rows of your file">
              <table>
                <thead>
                  <tr>
                    {table.headers.map((h, i) => (
                      <th key={i} className={i === map.answer || i === map.mark ? 'chosen' : ''}>
                        {h || `Column ${i + 1}`}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {table.rows.slice(0, 4).map((r, k) => (
                    <tr key={k}>
                      {r.map((c, i) => (
                        <td key={i} className={i === map.answer || i === map.mark ? 'chosen' : ''}>
                          {c}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="hint">Keep the rows in the order you marked them, to also check whether you got stricter or kinder along the way.</p>
          </Line>
        )}
        <Line className="line-action">
          {error && (
            <p className="problem" role="alert">
              {error}
            </p>
          )}
          <div className="actions">
            <button className="button button-main" onClick={submit}>
              Check these marks
            </button>
            <button
              className="button"
              onClick={() => {
                setTable(null)
                setError(null)
              }}
            >
              Use another file
            </button>
          </div>
        </Line>
      </div>
    )
  }

  return (
    <div className="sheet">
      <Line className="line-head">
        <h1 tabIndex={-1}>Bring in the answers you have marked</h1>
        <p className="lede">One row for each answer, with the mark you gave it. A Google Forms quiz export works as it is.</p>
      </Line>
      <Line>
        <div
          className={`drop ${over ? 'drop-over' : ''}`}
          onDragOver={(e) => {
            e.preventDefault()
            setOver(true)
          }}
          onDragLeave={() => setOver(false)}
          onDrop={(e) => {
            e.preventDefault()
            setOver(false)
            void open(e.dataTransfer.files[0])
          }}
        >
          <Upload aria-hidden="true" size={22} strokeWidth={1.75} />
          <p>Drop a CSV file here, or</p>
          <button className="button" onClick={() => file.current?.click()}>
            Choose a file
          </button>
          <input ref={file} type="file" accept=".csv,.tsv,.txt,text/csv" className="hidden" aria-label="CSV file with answers and marks" onChange={(e) => void open(e.target.files?.[0])} />
        </div>
        <div className="field paste">
          <label htmlFor={ids + 'paste'}>Or paste cells from a spreadsheet, with the column names on top</label>
          <textarea id={ids + 'paste'} rows={5} value={text} onChange={(e) => setText(e.target.value)} spellCheck={false} placeholder={'Student\tAnswer\tMark\nAsha\tA variable is a named place in memory\t5'} />
          <button className="button" disabled={!text.trim()} onClick={() => read(text, 'Pasted answers')}>
            Read these cells
          </button>
        </div>
        <p className="hint">
          Not sure about the layout? <a href={`${import.meta.env.BASE_URL}samples/example.csv`} download="same-mark-example.csv">Download an example file</a> and load it here.
        </p>
        {error && (
          <p className="problem" role="alert">
            {error}
          </p>
        )}
      </Line>
      <Line className="line-action">
        <h2>No file to hand? Try one of these</h2>
        <ul className="samples">
          {SAMPLES.map((s) => (
            <li key={s.id}>
              <button className="sample" onClick={() => onSample(s.id)}>
                <FileText aria-hidden="true" size={20} strokeWidth={1.75} />
                <span>
                  <strong>{s.title}</strong>
                  <span>{s.about}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </Line>
    </div>
  )
}
