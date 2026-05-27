import { useEffect, useMemo, useState } from 'react'

import DurationChart from './DurationChart'
import ResponseDiversity from './ResponseDiversity'
import VocabularyPathComparison from './VocabularyPathComparison'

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
const DEFAULT_VISIBLE_TRACE_COUNT = 5

const formatDateTime = (value: number | null) => {
  if (!value) {
    return '—'
  }

  return new Intl.DateTimeFormat(undefined, {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).format(new Date(value * 1000))
}

const formatRelativeTime = (value: number | null) => {
  if (!value) {
    return '—'
  }

  const deltaMs = Date.now() - value * 1000

  if (deltaMs < 5_000) {
    return 'Just now'
  }

  if (deltaMs < 60_000) {
    return `${Math.floor(deltaMs / 1000)}s ago`
  }

  if (deltaMs < 3_600_000) {
    return `${Math.floor(deltaMs / 60_000)}m ago`
  }

  return `${Math.floor(deltaMs / 3_600_000)}h ago`
}

const formatDuration = (durationMs: number) => `${durationMs.toFixed(1)}ms`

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

const App = () => {
  const [ensembles, setEnsembles] = useState<BagEnsemble[]>([])
  const [selectedBagId, setSelectedBagId] = useState<string | null>(null)
  const [isTraceTableExpanded, setIsTraceTableExpanded] = useState(false)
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

  const selectedEnsembleResults = useMemo(
    () => selectedEnsemble?.results ?? [],
    [selectedEnsemble],
  )

  useEffect(() => {
    setIsTraceTableExpanded(false)
  }, [selectedEnsemble?.bag_id])

  const successfulAnalysisResults = useMemo(
    () => selectedEnsembleResults.filter((result) => result.ok),
    [selectedEnsembleResults],
  )

  const visibleTraceResults = useMemo(() => {
    if (isTraceTableExpanded) {
      return selectedEnsembleResults
    }

    return selectedEnsembleResults.slice(0, DEFAULT_VISIBLE_TRACE_COUNT)
  }, [isTraceTableExpanded, selectedEnsembleResults])

  const hiddenTraceCount = Math.max(selectedEnsembleResults.length - visibleTraceResults.length, 0)
  const hasHiddenTraceResults = hiddenTraceCount > 0

  const handleSelectEnsemble = (bagId: string) => {
    setSelectedBagId(bagId)
  }

  const handleToggleTraceTable = () => {
    setIsTraceTableExpanded((currentValue) => !currentValue)
  }

  return (
    <main className="flex min-h-screen flex-col bg-app-bg text-stone-900">
      <header className="flex items-center justify-between border-b border-stone-200 bg-white px-6 py-4">
        <div className="flex items-baseline gap-3">
          <h1 className="text-base font-semibold tracking-tight text-stone-950">Pathbagger</h1>
          <span className="text-sm text-stone-400">Inspector</span>
        </div>

        <div className="flex items-center gap-5 text-xs text-stone-500">
          <div className="flex items-center gap-2">
            <span
              aria-hidden="true"
              className={`size-2 rounded-full ${isServerReachable ? 'bg-emerald-500' : 'bg-rose-400'}`}
            />
            <span
              aria-label={isServerReachable ? 'Dev server connected' : 'Dev server disconnected'}
              className={isServerReachable ? 'text-stone-700' : 'text-rose-600'}
            >
              {isServerReachable ? 'Connected' : 'Disconnected'}
            </span>
          </div>
          <span className="hidden text-stone-300 sm:inline" aria-hidden="true">/</span>
          <span className="hidden sm:inline">
            {lastUpdatedAt ? new Date(lastUpdatedAt).toLocaleTimeString() : 'Syncing...'}
          </span>
          <span className="hidden text-stone-300 md:inline" aria-hidden="true">/</span>
          <span className="hidden font-mono md:inline">{API_BASE_URL}</span>
        </div>
      </header>

      {errorMessage ? (
        <div className="border-b border-rose-200 bg-rose-50 px-6 py-2.5 text-xs text-rose-700">
          {errorMessage}
        </div>
      ) : null}

      <div className="flex flex-1 overflow-hidden">
        <aside className="flex w-80 shrink-0 flex-col border-r border-stone-200 bg-white">
          <div className="flex items-baseline justify-between border-b border-stone-200 px-5 py-3">
            <h2 className="text-sm font-semibold text-stone-950">Ensembles</h2>
            <span className="text-xs text-stone-400">{ensembles.length}</span>
          </div>

          <div className="flex-1 overflow-y-auto">
            {isLoading ? (
              <div className="px-5 py-10 text-center">
                <p className="text-sm text-stone-500">Loading runs...</p>
              </div>
            ) : null}

            {!isLoading && ensembles.length === 0 ? (
              <div className="px-5 py-10 text-center">
                <p className="text-sm font-medium text-stone-700">No ensembles yet</p>
                <p className="mt-2 text-xs leading-5 text-stone-400">
                  Run Python code using @bag(...) to see executions here.
                </p>
              </div>
            ) : null}

            {!isLoading && ensembles.length > 0
              ? ensembles.map((ensemble) => {
                  const isSelected = ensemble.bag_id === selectedEnsemble?.bag_id

                  return (
                    <button
                      key={ensemble.bag_id}
                      type="button"
                      tabIndex={0}
                      aria-label={`Inspect ensemble ${getFunctionLabel(ensemble.function_name)}`}
                      aria-pressed={isSelected}
                      onClick={() => handleSelectEnsemble(ensemble.bag_id)}
                      className={`w-full border-b border-stone-100 px-5 py-3.5 text-left transition focus:outline-none focus:ring-2 focus:ring-inset focus:ring-stone-300 ${
                        isSelected ? 'bg-stone-900 text-white' : 'bg-white hover:bg-stone-50'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <p className="truncate text-sm font-medium">
                          {getFunctionLabel(ensemble.function_name)}
                        </p>
                        <span
                          className={`shrink-0 text-[10px] font-medium uppercase tracking-wider ${
                            isSelected
                              ? ensemble.is_complete
                                ? 'text-stone-400'
                                : 'text-amber-300'
                              : ensemble.is_complete
                                ? 'text-stone-400'
                                : 'text-amber-600'
                          }`}
                        >
                          {ensemble.is_complete ? 'Complete' : 'Running'}
                        </span>
                      </div>
                      <div
                        className={`mt-2 flex items-center justify-between text-[11px] ${
                          isSelected ? 'text-stone-400' : 'text-stone-400'
                        }`}
                      >
                        <span>{formatRelativeTime(ensemble.created_at)}</span>
                        <span>
                          {ensemble.results.length}/{ensemble.total_attempts} traces
                        </span>
                      </div>
                    </button>
                  )
                })
              : null}
          </div>
        </aside>

        <section className="flex flex-1 flex-col overflow-y-auto bg-white">
          {!selectedEnsemble ? (
            <div className="flex flex-1 items-center justify-center">
              <div className="text-center">
                <p className="text-sm font-medium text-stone-700">Select a run</p>
                <p className="mt-1 text-xs text-stone-400">Choose an ensemble to inspect its traces.</p>
              </div>
            </div>
          ) : (
            <>
              <div className="border-b border-stone-200 px-5 py-4 sm:px-6">
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <h2 className="truncate text-2xl font-semibold tracking-tight text-stone-950">
                      {getFunctionLabel(selectedEnsemble.function_name)}
                    </h2>
                    <p className="mt-1 truncate font-mono text-xs text-stone-400">
                      {selectedEnsemble.function_name}
                    </p>
                    <p className="mt-0.5 truncate font-mono text-xs text-stone-300">
                      {selectedEnsemble.bag_id}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 text-xs font-medium uppercase tracking-wider ${
                      selectedEnsemble.is_complete ? 'text-stone-400' : 'text-amber-600'
                    }`}
                  >
                    {selectedEnsemble.is_complete ? 'Complete' : 'Running'}
                  </span>
                </div>

                <div className="mt-3 overflow-x-auto">
                  <table
                    className="w-full min-w-[28rem] border-collapse text-left text-xs"
                    aria-label="Ensemble timing and trace counts"
                  >
                    <thead>
                      <tr className="border-b border-stone-200 bg-stone-50/80">
                        <th scope="col" className="px-2 py-1.5 font-medium text-stone-500">
                          Created
                        </th>
                        <th scope="col" className="px-2 py-1.5 font-medium text-stone-500">
                          Primary
                        </th>
                        <th scope="col" className="px-2 py-1.5 font-medium text-stone-500">
                          Completed
                        </th>
                        <th scope="col" className="px-2 py-1.5 font-medium text-stone-500">
                          Traces
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr className="border-b border-stone-200">
                        <td className="px-2 py-1.5 font-mono font-medium text-stone-800 tabular-nums">
                          {formatDateTime(selectedEnsemble.created_at)}
                        </td>
                        <td className="px-2 py-1.5 font-mono font-medium text-stone-800 tabular-nums">
                          {formatDateTime(selectedEnsemble.primary_completed_at)}
                        </td>
                        <td className="px-2 py-1.5 font-mono font-medium text-stone-800 tabular-nums">
                          {formatDateTime(selectedEnsemble.completed_at)}
                        </td>
                        <td className="px-2 py-1.5 font-mono font-medium text-stone-800 tabular-nums">
                          {selectedEnsemble.results.length}/{selectedEnsemble.total_attempts}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="flex-1 px-5 py-3 sm:px-6 sm:py-4">
                {selectedEnsembleResults.length === 0 ? (
                  <div className="flex flex-1 items-center justify-center py-16 text-center">
                    <div>
                      <p className="text-sm font-medium text-stone-700">No trace payloads yet</p>
                      <p className="mt-1 text-xs text-stone-400">
                        Results will appear here once the bag starts resolving.
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-6">
                    <section aria-label="Trace results">
                      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <h3 className="text-sm font-semibold text-stone-950">Traces</h3>
                          <p className="mt-1 text-xs text-stone-500">
                            Showing {visibleTraceResults.length} of {selectedEnsembleResults.length} traces.
                          </p>
                        </div>

                        {selectedEnsembleResults.length > DEFAULT_VISIBLE_TRACE_COUNT ? (
                          <button
                            type="button"
                            tabIndex={0}
                            aria-controls="trace-results-table"
                            aria-expanded={isTraceTableExpanded}
                            aria-label={
                              isTraceTableExpanded
                                ? 'Show fewer traces'
                                : `Show all ${selectedEnsembleResults.length} traces`
                            }
                            onClick={handleToggleTraceTable}
                            className="inline-flex items-center rounded-md border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 transition hover:border-stone-400 hover:text-stone-950 focus:outline-none focus:ring-2 focus:ring-stone-300"
                          >
                            {isTraceTableExpanded
                              ? `Show first ${DEFAULT_VISIBLE_TRACE_COUNT}`
                              : `Show all ${selectedEnsembleResults.length}`}
                          </button>
                        ) : null}
                      </div>

                      <div id="trace-results-table" className="overflow-x-auto">
                        <table
                          className="w-full min-w-[min(100%,42rem)] border-collapse text-left"
                          aria-label="Trace results for this ensemble"
                        >
                          <colgroup>
                            <col className="w-[7rem]" />
                            <col className="w-[4.5rem]" />
                            <col className="w-[5.5rem]" />
                            <col />
                          </colgroup>
                          <thead>
                            <tr className="border-b border-stone-200 bg-stone-50/80">
                              <th scope="col" className="px-2 py-1.5 text-xs font-medium text-stone-500">
                                Trace
                              </th>
                              <th scope="col" className="px-2 py-1.5 text-xs font-medium text-stone-500">
                                Status
                              </th>
                              <th
                                scope="col"
                                className="px-2 py-1.5 text-right text-xs font-medium text-stone-500 tabular-nums"
                              >
                                Duration
                              </th>
                              <th scope="col" className="px-2 py-1.5 text-xs font-medium text-stone-500">
                                Response
                              </th>
                            </tr>
                          </thead>
                          <tbody>
                            {visibleTraceResults.map((result) => (
                              <tr
                                key={`${selectedEnsemble.bag_id}-${result.index}`}
                                className="border-b border-stone-200 align-top odd:bg-white even:bg-stone-50/60"
                              >
                                <td className="px-2 py-1.5 text-sm font-semibold text-stone-950">
                                  {getResultLabel(result)}
                                </td>
                                <td className="px-2 py-1.5">
                                  <span
                                    className={`text-[11px] font-medium uppercase tracking-wider ${
                                      result.ok ? 'text-emerald-600' : 'text-rose-600'
                                    }`}
                                  >
                                    {result.ok ? 'Success' : 'Error'}
                                  </span>
                                </td>
                                <td className="px-2 py-1.5 text-right text-xs text-stone-500 tabular-nums">
                                  {formatDuration(result.duration_ms)}
                                </td>
                                <td className="min-w-0 px-2 py-1.5">
                                  {result.ok ? (
                                    <pre className="overflow-x-auto whitespace-pre-wrap break-words font-mono text-xs leading-5 text-stone-700">
                                      {result.value ?? 'No result value recorded.'}
                                    </pre>
                                  ) : (
                                    <div>
                                      <p className="text-xs font-medium leading-5 text-rose-700">
                                        {result.exception_type ?? 'Error'}
                                      </p>
                                      <pre className="mt-1 overflow-x-auto whitespace-pre-wrap break-words font-mono text-xs leading-5 text-rose-600">
                                        {result.error ?? 'Unknown error'}
                                      </pre>
                                    </div>
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>

                      {hasHiddenTraceResults ? (
                        <p className="mt-3 text-xs text-stone-400">
                          {hiddenTraceCount} more trace{hiddenTraceCount === 1 ? '' : 's'} hidden to keep the
                          inspector compact.
                        </p>
                      ) : null}
                    </section>

                    <section
                      aria-label="Analysis"
                      className="border-t border-stone-200 pt-6"
                    >
                      <div className="mb-4 flex items-center justify-between gap-3">
                        <div>
                          <h3 className="text-sm font-semibold text-stone-950">Analysis</h3>
                          <p className="mt-1 text-xs text-stone-500">
                            Duration includes all traces. Response analysis includes successful traces only.
                          </p>
                        </div>
                        <span className="text-xs text-stone-400">
                          {selectedEnsembleResults.length} total / {successfulAnalysisResults.length} successful
                        </span>
                      </div>

                      <div className="grid gap-6 xl:grid-cols-2">
                        <DurationChart
                          results={selectedEnsembleResults}
                          wordCountResults={successfulAnalysisResults}
                        />
                        <ResponseDiversity results={successfulAnalysisResults} />
                      </div>

                      <div className="mt-6">
                        <VocabularyPathComparison results={successfulAnalysisResults} />
                      </div>
                    </section>
                  </div>
                )}
              </div>
            </>
          )}
        </section>
      </div>
    </main>
  )
}

export default App
