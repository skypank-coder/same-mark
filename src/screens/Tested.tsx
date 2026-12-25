import results from '../../research/confirm.json'
import { Line } from '../components/Script'

const pct = (n: number) => `${Math.round(n * 100)}%`
const tiny = (n: number) => (n < 0.01 ? 'under 1%' : pct(n))
const { mohler_slips: cs, mohler_second_human: human } = results.seen_before
const fresh = results.untouched
const drift = results.drift_noticed

const ROWS = [
  { name: 'Short computer science answers', ...cs },
  { name: 'Computer networking, new questions', ...fresh.saf_unseen_questions },
  { name: 'School science, new questions', ...fresh.scientsbank_unseen_questions },
  { name: 'School science, new subjects', ...fresh.scientsbank_unseen_domains },
]

export function Tested() {
  return (
    <div className="sheet prose">
      <Line className="line-head">
        <h1 tabIndex={-1}>How it was tested</h1>
        <p className="lede">
          Real marked answers were taken from open datasets, and 3% of the marks were changed on purpose by about half of the maximum. A good checker should find those slips and leave the other marks alone.
        </p>
      </Line>

      <Line>
        <div className="table-wrap" tabIndex={0} role="region" aria-label="Test results">
          <table className="results">
            <thead>
              <tr>
                <th scope="col">Kind of answer</th>
                <th scope="col">Answers</th>
                <th scope="col">Slips found</th>
                <th scope="col">Found without reading the answers</th>
                <th scope="col">Good marks flagged</th>
              </tr>
            </thead>
            <tbody>
              {ROWS.map((r) => (
                <tr key={r.name}>
                  <th scope="row">{r.name}</th>
                  <td>{r.answers.toLocaleString('en')}</td>
                  <td className="strong">{pct(r.found)}</td>
                  <td>{pct(r.found_without_reading)}</td>
                  <td>{tiny(r.good_marks_flagged)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="hint">
          "Found without reading" flags the same number of marks, using only their distance from the average. The settings were fixed before these runs. The last three rows had never been used for anything. The first row was not used for tuning, but earlier versions had been
          scored on it.
        </p>
      </Line>

      <Line className="line-section">
        <h2>Where it works and where it does not</h2>
        <p>
          It works best on short, factual answers. There it found {pct(cs.found)} of the slips and flagged {tiny(cs.good_marks_flagged)} of the good marks. On longer answers and in school science it found fewer than half, and flagged more marks that were fine.
        </p>
        <p>Treat it as an extra pair of eyes. A clean result does not prove that every mark is right.</p>
      </Line>

      <Line className="line-section">
        <h2>Does a second person agree with it?</h2>
        <p>
          Every computer science answer had been marked by two people. The tool was shown only one person's marks and flagged {human.flagged} of them. In {pct(human.backed)} of those cases the other person had moved the mark the same way by at least 1 out of 5. Picking marks at
          random with the same score would give {pct(human.by_chance)}. The difference is real but small, because people often disagree with each other too.
        </p>
      </Line>

      <Line className="line-section">
        <h2>Spotting a marker who gets stricter</h2>
        <p>
          In simulated piles, a marker who became stricter by 20% of the maximum was noticed {pct(drift['0.2'])} of the time. At 10% it was noticed {pct(drift['0.1'])} of the time. When nothing had changed, it raised a false alarm {pct(drift['0.0'])} of the time.
        </p>
      </Line>

      <Line className="line-section">
        <h2>A model that was trained and then dropped</h2>
        <p>
          A custom version of the language model was trained on about 5,700 marked answers. It looked better during development, then did worse than the standard one on unseen exams. The app uses the standard one. Both sets of results are in the source code.
        </p>
      </Line>

      <Line className="line-section">
        <h2>What it cannot do</h2>
        <ul>
          <li>It does not know your mark scheme. If you marked every similar answer the same wrong way, it will not notice.</li>
          <li>It has only been tested on typed answers in English. It cannot read handwriting.</li>
          <li>It needs at least 6 written answers to a question before it can compare them.</li>
          <li>It never suggests a mark by itself. It shows you what you gave to similar answers.</li>
        </ul>
      </Line>

      <Line className="line-section">
        <h2>Data and model</h2>
        <p>
          Answers come from <a href="https://huggingface.co/datasets/nkazi/MohlerASAG">Mohler ASAG</a>, <a href="https://huggingface.co/datasets/Short-Answer-Feedback/saf_communication_networks_english">SAF</a> and{' '}
          <a href="https://huggingface.co/datasets/nkazi/SciEntsBank">SciEntsBank</a>, all shared under CC BY 4.0. The language model is <a href="https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2">all-MiniLM-L6-v2</a>, shared under Apache 2.0. It runs inside your
          browser.
        </p>
      </Line>
    </div>
  )
}
