import { useEffect, useMemo, useState } from 'react'

type BagResult = {
  index: number
  is_primary: boolean
  ok: boolean
  duration_ms: number
  value: string | null
  error: string | null
  exception_type: string | null
}

type BagEnsemble = {
  bag_id: string
  function_name: string
  total_attempts: number
  created_at: number
  started_at: number
  primary_completed_at: number | null
  completed_at: number | null
  is_complete: boolean
  results: BagResult[]
}

const API_BASE_URL =
  import.meta.env.VITE_PATHBAGGER_API_URL?.replace(/\/$/, '') ?? 'http://127.0.0.1:8787'
const POLL_INTERVAL_MS = 1500

const formatDateTime = (value: number | null) => {
  if (!value) {
    return 'Waiting...'
  }

  return new Intl.DateTimeFormat(undefined, {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).format(new Date(value * 1000))
}

const formatDuration = (durationMs: number) => `${durationMs.toFixed(2)} ms`

const getFunctionLabel = (functionName: string) => {
  const nameParts = functionName.split('.')
  return nameParts[nameParts.length - 1] ?? functionName
}

const getResultLabel = (result: BagResult) => {
  if (result.is_primary) {
    return 'Primary'
  }

  return `Shadow ${result.index}`
}

function App() {
  const [ensembles, setEnsembles] = useState<BagEnsemble[]>([])
  const [selectedBagId, setSelectedBagId] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [isServerReachable, setIsServerReachable] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [lastUpdatedAt, setLastUpdatedAt] = useState<number | null>(null)

  useEffect(() => {
    let isMounted = true

    const fetchInspectorData = async () => {
      try {
        const [healthResponse, ensemblesResponse] = await Promise.all([
          fetch(`${API_BASE_URL}/api/health`),
          fetch(`${API_BASE_URL}/api/ensembles`),
        ])

        if (!healthResponse.ok || !ensemblesResponse.ok) {
          throw new Error('The Pathbagger dev server is running, but the inspector API failed.')
        }

        const ensemblesPayload = (await ensemblesResponse.json()) as { ensembles: BagEnsemble[] }

        if (!isMounted) {
          return
        }

        setIsServerReachable(true)
        setErrorMessage(null)
        setEnsembles(ensemblesPayload.ensembles)
        setLastUpdatedAt(Date.now())
        setSelectedBagId((currentBagId) => {
          if (currentBagId && ensemblesPayload.ensembles.some((ensemble) => ensemble.bag_id === currentBagId)) {
            return currentBagId
          }

          return ensemblesPayload.ensembles[0]?.bag_id ?? null
        })
      } catch (error) {
        if (!isMounted) {
          return
        }

        setIsServerReachable(false)
        setErrorMessage(error instanceof Error ? error.message : 'Unable to reach the Pathbagger dev server.')
      } finally {
        if (isMounted) {
          setIsLoading(false)
        }
      }
    }

    void fetchInspectorData()
    const intervalId = window.setInterval(() => {
      void fetchInspectorData()
    }, POLL_INTERVAL_MS)

    return () => {
      isMounted = false
      window.clearInterval(intervalId)
    }
  }, [])

  const selectedEnsemble = useMemo(() => {
    if (!selectedBagId) {
      return ensembles[0] ?? null
    }

    return ensembles.find((ensemble) => ensemble.bag_id === selectedBagId) ?? ensembles[0] ?? null
  }, [ensembles, selectedBagId])

  const handleSelectEnsemble = (bagId: string) => {
    setSelectedBagId(bagId)
  }

  return (
    <main className="min-h-screen bg-slate-950 text-slate-100">
      <div className="mx-auto flex min-h-screen max-w-7xl flex-col px-4 py-6 sm:px-6 lg:px-8">
        <header className="mb-6 flex flex-col gap-4 rounded-2xl border border-slate-800 bg-slate-900/70 p-6 shadow-2xl shadow-slate-950/40">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-medium uppercase tracking-[0.2em] text-violet-300">Pathbagger</p>
              <h1 className="mt-2 text-3xl font-semibold text-white">Bag Dev Server</h1>
              <p className="mt-2 max-w-3xl text-sm text-slate-400">
                Inspect bagged ensembles while your Python app keeps its normal control flow.
              </p>
            </div>
            <div className="flex items-center gap-3">
              <div
                aria-label={isServerReachable ? 'Dev server connected' : 'Dev server disconnected'}
                className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-medium ${
                  isServerReachable
                    ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
                    : 'border-rose-500/30 bg-rose-500/10 text-rose-200'
                }`}
              >
                {isServerReachable ? 'Connected' : 'Disconnected'}
              </div>
            </div>
          </div>

          <div className="grid gap-3 text-sm text-slate-400 sm:grid-cols-3">
            <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-4">
              <p className="text-xs uppercase tracking-[0.2em] text-slate-500">API</p>
              <p className="mt-2 break-all font-mono text-xs text-slate-200">{API_BASE_URL}</p>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-4">
              <p className="text-xs uppercase tracking-[0.2em] text-slate-500">Ensembles</p>
              <p className="mt-2 text-xl font-semibold text-white">{ensembles.length}</p>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-4">
              <p className="text-xs uppercase tracking-[0.2em] text-slate-500">Last Poll</p>
              <p className="mt-2 text-sm text-slate-200">
                {lastUpdatedAt ? new Date(lastUpdatedAt).toLocaleTimeString() : 'Waiting...'}
              </p>
            </div>
          </div>

          {errorMessage ? (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-100">
              {errorMessage}
            </div>
          ) : null}
        </header>

        <section className="grid flex-1 gap-6 lg:grid-cols-[360px_minmax(0,1fr)]">
          <aside className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-semibold text-white">Recent Ensembles</h2>
              <p className="text-xs uppercase tracking-[0.2em] text-slate-500">Polling</p>
            </div>

            {isLoading ? (
              <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-4 text-sm text-slate-400">
                Loading inspector data...
              </div>
            ) : null}

            {!isLoading && ensembles.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-700 bg-slate-950/50 p-5 text-sm text-slate-400">
                No bagged ensembles yet. Start the dev server, then run Python code using <code>@bag(...)</code>.
              </div>
            ) : null}

            <div className="flex max-h-[70vh] flex-col gap-3 overflow-y-auto pr-1">
              {ensembles.map((ensemble) => {
                const isSelected = ensemble.bag_id === selectedEnsemble?.bag_id

                return (
                  <button
                    key={ensemble.bag_id}
                    type="button"
                    onClick={() => handleSelectEnsemble(ensemble.bag_id)}
                    className={`rounded-xl border px-4 py-4 text-left transition focus:outline-none focus:ring-2 focus:ring-violet-400 ${
                      isSelected
                        ? 'border-violet-500/50 bg-violet-500/10'
                        : 'border-slate-800 bg-slate-950/70 hover:border-slate-700 hover:bg-slate-950'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <p className="text-sm font-semibold text-white">{getFunctionLabel(ensemble.function_name)}</p>
                        <p className="mt-1 font-mono text-[11px] text-slate-500">{ensemble.bag_id}</p>
                      </div>
                      <span
                        className={`rounded-full px-2 py-1 text-[11px] font-medium ${
                          ensemble.is_complete
                            ? 'bg-emerald-500/10 text-emerald-200'
                            : 'bg-amber-500/10 text-amber-200'
                        }`}
                      >
                        {ensemble.is_complete ? 'Complete' : 'Running'}
                      </span>
                    </div>

                    <div className="mt-4 grid grid-cols-2 gap-3 text-xs text-slate-400">
                      <div>
                        <p className="uppercase tracking-[0.2em] text-slate-500">Results</p>
                        <p className="mt-1 text-sm text-slate-200">
                          {ensemble.results.length}/{ensemble.total_attempts}
                        </p>
                      </div>
                      <div>
                        <p className="uppercase tracking-[0.2em] text-slate-500">Created</p>
                        <p className="mt-1 text-sm text-slate-200">{formatDateTime(ensemble.created_at)}</p>
                      </div>
                    </div>
                  </button>
                )
              })}
            </div>
          </aside>

          <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
            {!selectedEnsemble ? (
              <div className="flex h-full min-h-[320px] items-center justify-center rounded-xl border border-dashed border-slate-700 bg-slate-950/50 p-8 text-center text-sm text-slate-400">
                Select an ensemble to inspect its bagged results.
              </div>
            ) : (
              <div className="flex h-full flex-col">
                <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-5">
                  <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
                    <div>
                      <p className="text-sm uppercase tracking-[0.2em] text-violet-300">Selected Ensemble</p>
                      <h2 className="mt-2 text-2xl font-semibold text-white">
                        {getFunctionLabel(selectedEnsemble.function_name)}
                      </h2>
                      <p className="mt-2 font-mono text-xs text-slate-500">{selectedEnsemble.bag_id}</p>
                    </div>

                    <div className="grid gap-3 text-sm text-slate-300 sm:grid-cols-3">
                      <div className="rounded-xl border border-slate-800 bg-slate-900/70 px-4 py-3">
                        <p className="text-xs uppercase tracking-[0.2em] text-slate-500">Created</p>
                        <p className="mt-2 text-sm text-white">{formatDateTime(selectedEnsemble.created_at)}</p>
                      </div>
                      <div className="rounded-xl border border-slate-800 bg-slate-900/70 px-4 py-3">
                        <p className="text-xs uppercase tracking-[0.2em] text-slate-500">Primary Done</p>
                        <p className="mt-2 text-sm text-white">
                          {formatDateTime(selectedEnsemble.primary_completed_at)}
                        </p>
                      </div>
                      <div className="rounded-xl border border-slate-800 bg-slate-900/70 px-4 py-3">
                        <p className="text-xs uppercase tracking-[0.2em] text-slate-500">Completed</p>
                        <p className="mt-2 text-sm text-white">{formatDateTime(selectedEnsemble.completed_at)}</p>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="mt-4 grid gap-4 xl:grid-cols-2">
                  {selectedEnsemble.results.map((result) => (
                    <article
                      key={`${selectedEnsemble.bag_id}-${result.index}`}
                      className="rounded-xl border border-slate-800 bg-slate-950/80 p-5"
                    >
                      <div className="flex items-start justify-between gap-4">
                        <div>
                          <p className="text-sm font-semibold text-white">{getResultLabel(result)}</p>
                          <p className="mt-1 text-xs uppercase tracking-[0.2em] text-slate-500">
                            {result.ok ? 'Success' : 'Error'}
                          </p>
                        </div>

                        <span
                          className={`rounded-full px-2 py-1 text-[11px] font-medium ${
                            result.ok ? 'bg-emerald-500/10 text-emerald-200' : 'bg-rose-500/10 text-rose-200'
                          }`}
                        >
                          {formatDuration(result.duration_ms)}
                        </span>
                      </div>

                      <div className="mt-4 rounded-xl border border-slate-800 bg-slate-900/70 p-4">
                        {result.ok ? (
                          <pre className="overflow-x-auto whitespace-pre-wrap break-words font-mono text-xs leading-6 text-slate-200">
                            {result.value ?? 'No result value recorded.'}
                          </pre>
                        ) : (
                          <div className="space-y-2 text-sm text-rose-100">
                            <p className="font-medium">{result.exception_type ?? 'Error'}</p>
                            <pre className="overflow-x-auto whitespace-pre-wrap break-words font-mono text-xs leading-6 text-rose-100">
                              {result.error ?? 'Unknown error'}
                            </pre>
                          </div>
                        )}
                      </div>
                    </article>
                  ))}
                </div>
              </div>
            )}
          </section>
        </section>
      </div>
    </main>
  )
}

export default App
