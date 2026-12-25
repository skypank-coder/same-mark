import type { MarkedSet } from './engine/types'

export interface SampleInfo {
  id: string
  title: string
  about: string
}

export const SAMPLES: SampleInfo[] = [
  {
    id: 'class',
    title: 'A real class',
    about: 'Computer science answers from the University of North Texas, with the marks their teaching assistant gave.',
  },
  {
    id: 'tired',
    title: 'A tired marker (simulated)',
    about: 'The same answers with marks we changed on purpose, so the marker gets stricter towards the end of the pile.',
  },
]

interface SampleFile {
  title: string
  note: string
  questions: { text: string; max: number }[]
  /** [student, question number, answer, mark] */
  rows: [string, number, string, number][]
}

export async function loadSample(id: string): Promise<MarkedSet> {
  const res = await fetch(`${import.meta.env.BASE_URL}samples/${id}.json`)
  if (!res.ok) throw new Error('The sample class did not load. Check your connection and try again.')
  const file = (await res.json()) as SampleFile
  return {
    title: file.title,
    note: file.note,
    rows: file.rows.map(([student, q, answer, mark], index) => ({ index, student, question: file.questions[q]!.text, answer, mark })),
    maxMarks: Object.fromEntries(file.questions.map((q) => [q.text, q.max])),
  }
}

const WIDTH = 384

/**
 * Ready-made vectors for the samples, used only if the model cannot load on this device.
 * The size is checked, because a missing file can come back as a web page with status 200.
 */
export async function sampleVectors(id: string, count: number): Promise<Float32Array[]> {
  const res = await fetch(`${import.meta.env.BASE_URL}samples/${id}.vec`)
  const bytes = new Int8Array(await res.arrayBuffer())
  if (!res.ok || bytes.length !== count * WIDTH) throw new Error('The prepared results for this sample are missing.')
  const width = WIDTH
  return Array.from({ length: count }, (_, i) => {
    const v = Float32Array.from(bytes.subarray(i * width, (i + 1) * width))
    const size = Math.hypot(...v) || 1
    return v.map((x) => x / size)
  })
}
