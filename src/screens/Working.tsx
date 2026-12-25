import { Line } from '../components/Script'

export function Working({ progress, failure, onStop, onRetry }: { progress: { done: number; total: number }; failure: string | null; onStop: () => void; onRetry: () => void }) {
  if (failure) {
    return (
      <div className="sheet">
        <Line className="line-head">
          <h1 tabIndex={-1}>The check could not finish</h1>
          <p className="lede" role="alert">
            {failure}
          </p>
        </Line>
        <Line className="line-action">
          <p>Your file has not left this device. A recent version of Chrome, Edge, Firefox or Safari should work.</p>
          <div className="actions">
            <button className="button button-main" onClick={onRetry}>
              Try again
            </button>
            <button className="button" onClick={onStop}>
              Back to the start
            </button>
          </div>
        </Line>
      </div>
    )
  }
  const started = progress.total > 0
  return (
    <div className="sheet">
      <Line className="line-head">
        <h1 tabIndex={-1}>{started ? 'Reading the answers' : 'Getting the reader ready'}</h1>
        <p className="lede">{started ? 'Each answer is compared with every other answer to the same question.' : 'The language model is about 30 MB. It downloads once, then your browser keeps it.'}</p>
      </Line>
      <Line className="line-action">
        <progress max={progress.total || 1} value={started ? progress.done : undefined} aria-label="Answers read" />
        <p className="count">{started ? `${progress.done} of ${progress.total} different answers` : 'One moment'}</p>
        <div className="actions">
          <button className="button" onClick={onStop}>
            Stop
          </button>
        </div>
      </Line>
    </div>
  )
}
