import { env, pipeline, type FeatureExtractionPipeline } from '@huggingface/transformers'

// Everything loads from this site. Nothing is requested from a third party.
env.allowRemoteModels = false
env.allowLocalModels = true
// This must be a path. Given a full URL, the library skips its file check and loads no tokenizer.
env.localModelPath = `${import.meta.env.BASE_URL}models/`
env.backends.onnx.wasm!.wasmPaths = new URL(`${import.meta.env.BASE_URL}ort/`, self.location.origin).href
env.backends.onnx.wasm!.numThreads = self.crossOriginIsolated ? Math.min(4, Math.max(1, (navigator.hardwareConcurrency || 2) - 1)) : 1

export type Request = { type: 'load' } | { type: 'embed'; job: number; texts: string[] }
export type Response =
  | { type: 'ready' }
  | { type: 'progress'; job: number; done: number; total: number }
  | { type: 'vectors'; job: number; vectors: Float32Array[] }
  | { type: 'error'; job?: number; message: string }

let loading: Promise<FeatureExtractionPipeline> | null = null
const load = () =>
  (loading ??= pipeline('feature-extraction', 'all-MiniLM-L6-v2', { dtype: 'q8', device: 'wasm' }).catch((error) => {
    loading = null
    throw error
  }))

const send = (message: Response, transfer: Transferable[] = []) => self.postMessage(message, { transfer })

self.onmessage = async ({ data }: MessageEvent<Request>) => {
  const job = data.type === 'embed' ? data.job : undefined
  try {
    const extract = await load()
    if (data.type === 'load') return send({ type: 'ready' })
    const { texts } = data
    const vectors: Float32Array[] = new Array(texts.length)
    const order = texts.map((_, i) => i).sort((a, b) => texts[a]!.length - texts[b]!.length)
    const size = 16
    for (let start = 0; start < order.length; start += size) {
      const batch = order.slice(start, start + size)
      const out = await extract(batch.map((i) => texts[i]!), { pooling: 'mean', normalize: true })
      const width = out.dims[1]!
      const flat = out.data as Float32Array
      batch.forEach((i, k) => (vectors[i] = flat.slice(k * width, (k + 1) * width)))
      send({ type: 'progress', job: data.job, done: Math.min(start + size, order.length), total: order.length })
    }
    send({ type: 'vectors', job: data.job, vectors }, vectors.map((v) => v.buffer))
  } catch (error) {
    send({ type: 'error', job, message: error instanceof Error ? error.message : String(error) })
  }
}
