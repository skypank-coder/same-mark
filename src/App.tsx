import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { analyse } from './engine/kernel'
import type { Analysis, MarkedSet } from './engine/types'
import { embedRows, warmUp } from './model/client'
import { loadSample, sampleVectors } from './samples'
import { CaseView } from './screens/CaseView'
import { Load } from './screens/Load'
import { MarkSheet } from './screens/MarkSheet'
import { Record } from './screens/Record'
import { Start } from './screens/Start'
import { Tested } from './screens/Tested'
import { Working } from './screens/Working'
import type { Decision, Decisions } from './decisions'

export type View = 'start' | 'load' | 'working' | 'sheet' | 'case' | 'record' | 'tested'
interface Place {
  view: View
  at: number
}

const NEEDS_CLASS: View[] = ['sheet', 'case', 'record']

export function App() {
  const [place, setPlace] = useState<Place>({ view: 'start', at: 0 })
  const [set, setSet] = useState<MarkedSet | null>(null)
  const [analysis, setAnalysis] = useState<Analysis | null>(null)
  const [decisions, setDecisions] = useState<Decisions>({})
  const [progress, setProgress] = useState({ done: 0, total: 0 })
  const [failure, setFailure] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const running = useRef<AbortController | null>(null)
  const main = useRef<HTMLElement>(null)

  const go = useCallback((view: View, at = 0, replace = false) => {
    history[replace ? 'replaceState' : 'pushState']({ view, at }, '')
    setPlace({ view, at })
  }, [])

  useEffect(() => {
    history.replaceState({ view: 'start', at: 0 }, '')
    const back = (e: PopStateEvent) => {
      running.current?.abort()
      setPlace((e.state as Place | null) ?? { view: 'start', at: 0 })
    }
    addEventListener('popstate', back)
    const timer = setTimeout(warmUp, 600)
    return () => {
      removeEventListener('popstate', back)
      clearTimeout(timer)
    }
  }, [])

  useEffect(() => {
    scrollTo({ top: 0 })
    main.current?.querySelector<HTMLElement>('h1')?.focus({ preventScroll: true })
  }, [place.view, place.at])

  const run = useCallback(
    async (next: MarkedSet, sampleId?: string) => {
      running.current?.abort()
      const control = new AbortController()
      running.current = control
      setSet(next)
      setAnalysis(null)
      setDecisions({})
      setFailure(null)
      setNotice(null)
      setProgress({ done: 0, total: 0 })
      go('working')
      try {
        let vectors: (Float32Array | null)[]
        try {
          vectors = await embedRows(next.rows, (done, total) => setProgress({ done, total }), control.signal)
        } catch (error) {
          if (control.signal.aborted) throw error
          console.error('The language model did not start:', error)
          if (!sampleId) throw error
          vectors = await sampleVectors(sampleId, next.rows.length)
          setNotice('The language model could not start in this browser, so this sample uses results prepared earlier with the same model.')
        }
        if (control.signal.aborted) return
        setAnalysis(analyse(next, vectors))
        go('sheet', 0, true)
      } catch (error) {
        if (control.signal.aborted) return
        setFailure(error instanceof Error ? error.message : 'Something went wrong.')
      }
    },
    [go],
  )

  const openSample = useCallback(
    async (id: string) => {
      try {
        await run(await loadSample(id), id)
      } catch (error) {
        setFailure(error instanceof Error ? error.message : 'The sample class did not load.')
        go('working')
      }
    },
    [go, run],
  )

  const decide = useCallback((id: string, decision: Decision | null) => {
    setDecisions((all) => {
      const next = { ...all }
      if (decision) next[id] = decision
      else delete next[id]
      return next
    })
  }, [])

  const view: View = NEEDS_CLASS.includes(place.view) && !(set && analysis) ? 'start' : place.view
  const screen = useMemo(() => {
    if (view === 'load') return <Load onReady={(s) => run(s)} onSample={openSample} />
    if (view === 'working')
      return (
        <Working
          progress={progress}
          failure={failure}
          onStop={() => {
            running.current?.abort()
            go('start')
          }}
          onRetry={() => (set ? run(set) : go('load'))}
        />
      )
    if (view === 'tested') return <Tested />
    if (set && analysis) {
      if (view === 'sheet') return <MarkSheet set={set} analysis={analysis} decisions={decisions} notice={notice} onOpen={(i) => go('case', i)} onRecord={() => go('record')} />
      if (view === 'case')
        return (
          <CaseView
            key={place.at}
            set={set}
            cases={analysis.cases}
            at={Math.min(place.at, analysis.cases.length - 1)}
            decisions={decisions}
            onDecide={decide}
            onMove={(i) => go('case', i)}
            onSheet={() => go('sheet')}
            onRecord={() => go('record')}
          />
        )
      if (view === 'record') return <Record set={set} analysis={analysis} decisions={decisions} onOpen={(i) => go('case', i)} onSheet={() => go('sheet')} />
    }
    return <Start onLoad={() => go('load')} onSample={() => openSample('class')} />
  }, [view, place.at, set, analysis, decisions, progress, failure, notice, go, run, openSample, decide])

  return (
    <>
      <a className="skip" href="#main">
        Skip to the paper
      </a>
      <header className="top">
        <button className="brand" onClick={() => go('start')} aria-label="Same Mark, back to the start">
          <svg viewBox="0 0 32 24" width="34" height="26" aria-hidden="true">
            <path d="M4 8c6.5-2 14.5-2.300 24-1.200" className="stroke-first" />
            <path d="M4 17.5c7.5-1.800 15.5-1.900 24-.6" className="stroke-second" />
          </svg>
          Same Mark
        </button>
        <nav aria-label="Site">
          <button className="text-button" onClick={() => go('load')}>
            Check my marking
          </button>
          <button className="text-button" onClick={() => go('tested')}>
            How it was tested
          </button>
        </nav>
      </header>
      <main id="main" ref={main}>
        {screen}
      </main>
      <footer className="foot">
        <p>Your file is read inside this browser tab. Student work is never uploaded, and nothing is saved when you close the page.</p>
        <p>
          <a href="https://github.com/skypank-coder/same-mark">Source code</a>
        </p>
      </footer>
    </>
  )
}
