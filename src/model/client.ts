import { isBlank } from '../engine/kernel'
import type { Row } from '../engine/types'
import type { Request, Response } from './worker'

let worker: Worker | null = null
let jobs = 0

function getWorker(): Worker {
  return (worker ??= new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }))
}
const post = (message: Request) => getWorker().postMessage(message)

/** Fetches the model early, so it is ready by the time someone needs it. */
export function warmUp() {
  post({ type: 'load' })
}

/** Turns each distinct answer into a vector on this device. Blank answers get null. */
export function embedRows(rows: Row[], onProgress: (done: number, total: number) => void, signal?: AbortSignal): Promise<(Float32Array | null)[]> {
  const place = new Map<string, number>()
  for (const { answer } of rows) if (!isBlank(answer) && !place.has(answer)) place.set(answer, place.size)
  const texts = [...place.keys()]
  if (texts.length === 0) return Promise.resolve(rows.map(() => null))

  const job = ++jobs
  const w = getWorker()
  return new Promise((resolve, reject) => {
    const finish = () => {
      w.removeEventListener('message', listen)
      w.removeEventListener('error', crash)
      signal?.removeEventListener('abort', stop)
    }
    const crash = () => {
      finish()
      worker?.terminate()
      worker = null
      reject(new Error('The reader stopped unexpectedly.'))
    }
    const stop = () => {
      finish()
      worker?.terminate()
      worker = null
      reject(new DOMException('Stopped', 'AbortError'))
    }
    const listen = ({ data }: MessageEvent<Response>) => {
      if (!('job' in data) || data.job !== job) return
      if (data.type === 'progress') onProgress(data.done, data.total)
      else if (data.type === 'vectors') {
        finish()
        resolve(rows.map((r) => (isBlank(r.answer) ? null : data.vectors[place.get(r.answer)!]!)))
      } else if (data.type === 'error') {
        finish()
        reject(new Error(data.message))
      }
    }
    w.addEventListener('message', listen)
    w.addEventListener('error', crash)
    signal?.addEventListener('abort', stop)
    post({ type: 'embed', job, texts })
  })
}
