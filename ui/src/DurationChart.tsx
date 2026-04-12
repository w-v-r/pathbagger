import { useMemo } from 'react'
import {
  Bar,
  BarChart,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'

import {
  type BagResult,
  computeDurationBinFits,
  computeDurationStats,
  computeHistogramBins,
  type HistogramBin,
} from './analysis'

type DurationChartProps = {
  results: BagResult[]
  wordCountResults: BagResult[]
}

type BinTooltipProps = {
  active?: boolean
  payload?: Array<{
    payload?: HistogramBin & {
      binLabel: string
      kdeCount?: number
      normalFitCount?: number
    }
  }>
  unitLabel?: string
  showDurationFit?: boolean
}

const PRIMARY_FILL = '#1c1917'
const SHADOW_FILL = '#a8a29e'
const KDE_STROKE = '#8b5cf6'
const NORMAL_FIT_STROKE = '#0ea5e9'

const formatDuration = (durationMs: number) => {
  if (durationMs >= 1_000) {
    const seconds = durationMs / 1_000
    return `${parseFloat(seconds.toFixed(2))}s`
  }

  return `${parseFloat(durationMs.toFixed(1))}ms`
}

const formatDurationBinLabel = (bin: HistogramBin) => {
  if (bin.rangeStart === bin.rangeEnd) {
    return formatDuration(bin.rangeStart)
  }

  return `${formatDuration(bin.rangeStart)} – ${formatDuration(bin.rangeEnd)}`
}

const formatWordCountBinLabel = (bin: HistogramBin) => {
  if (bin.rangeStart === bin.rangeEnd) {
    return `${Math.round(bin.rangeStart)}`
  }

  return `${Math.round(bin.rangeStart)}–${Math.round(bin.rangeEnd)}`
}

const getWordCount = (text: string) => {
  const trimmed = text.trim()

  if (!trimmed) return 0

  return trimmed.split(/\s+/).length
}

const BinTooltip = ({ active, payload, unitLabel, showDurationFit }: BinTooltipProps) => {
  if (!active || !payload?.length) return null

  const bin = payload[0]?.payload

  if (!bin) return null

  const kdeCount = bin.kdeCount
  const normalFitCount = bin.normalFitCount

  return (
    <div className="rounded-lg border border-stone-200 bg-white px-3 py-2 text-xs shadow-sm">
      <p className="font-semibold text-stone-800">
        {bin.binLabel}
        {unitLabel ? ` ${unitLabel}` : ''}
      </p>
      <dl className="mt-1 space-y-0.5 text-stone-600">
        <div className="flex items-center justify-between gap-4">
          <dt className="flex items-center gap-1.5">
            <span className="inline-block size-2 rounded-sm bg-stone-900" aria-hidden="true" />
            Primary
          </dt>
          <dd className="font-mono text-stone-800">{bin.primaryCount}</dd>
        </div>
        <div className="flex items-center justify-between gap-4">
          <dt className="flex items-center gap-1.5">
            <span className="inline-block size-2 rounded-sm bg-stone-400" aria-hidden="true" />
            Shadow
          </dt>
          <dd className="font-mono text-stone-800">{bin.shadowCount}</dd>
        </div>
        <div className="flex items-center justify-between gap-4 border-t border-stone-100 pt-0.5">
          <dt className="font-medium text-stone-700">Total</dt>
          <dd className="font-mono font-medium text-stone-800">{bin.count}</dd>
        </div>
        {showDurationFit && kdeCount !== undefined && normalFitCount !== undefined && (
          <div className="space-y-0.5 border-t border-stone-100 pt-1 text-[11px] text-stone-500">
            <div className="flex items-center justify-between gap-4">
              <dt className="flex items-center gap-1.5">
                <span
                  className="inline-block h-0.5 w-3 rounded-full"
                  style={{ backgroundColor: KDE_STROKE }}
                  aria-hidden="true"
                />
                KDE (expected)
              </dt>
              <dd className="font-mono text-stone-700">{kdeCount.toFixed(1)}</dd>
            </div>
            <div className="flex items-center justify-between gap-4">
              <dt className="flex items-center gap-1.5">
                <span
                  className="inline-block h-0.5 w-3 rounded-full border border-dashed"
                  style={{ borderColor: NORMAL_FIT_STROKE }}
                  aria-hidden="true"
                />
                Normal fit
              </dt>
              <dd className="font-mono text-stone-700">{normalFitCount.toFixed(1)}</dd>
            </div>
          </div>
        )}
      </dl>
    </div>
  )
}

const DurationTooltip = (props: BinTooltipProps) => (
  <BinTooltip {...props} showDurationFit />
)
const WordCountTooltip = (props: BinTooltipProps) => <BinTooltip {...props} unitLabel="words" />

const DurationChart = ({ results, wordCountResults }: DurationChartProps) => {
  const validCount = useMemo(
    () => results.filter((r) => Number.isFinite(r.duration_ms)).length,
    [results],
  )

  const durationStats = useMemo(() => computeDurationStats(results), [results])

  const durationBins = useMemo(() => {
    const values = results
      .filter((r) => Number.isFinite(r.duration_ms))
      .map((r) => ({ value: r.duration_ms, isPrimary: r.is_primary }))

    const rawBins = computeHistogramBins(values)
    const durationsMs = values.map((v) => v.value)
    const fits = computeDurationBinFits(durationsMs, rawBins)

    return rawBins.map((bin, index) => ({
      ...bin,
      binLabel: formatDurationBinLabel(bin),
      kdeCount: fits[index]?.kdeExpectedCount ?? 0,
      normalFitCount: fits[index]?.normalExpectedCount ?? 0,
    }))
  }, [results])

  const wordCountBins = useMemo(() => {
    const values = wordCountResults.map((r) => ({
      value: getWordCount(r.value ?? ''),
      isPrimary: r.is_primary,
    }))

    return computeHistogramBins(values).map((bin) => ({
      ...bin,
      binLabel: formatWordCountBinLabel(bin),
    }))
  }, [wordCountResults])

  const hasDuration = durationBins.length > 0
  const hasWordCount = wordCountBins.length > 0

  if (validCount === 0) {
    return (
      <section
        aria-label="Duration analysis"
        className="rounded-lg border border-stone-200 bg-white"
      >
        <div className="border-b border-stone-200 px-4 py-3">
          <h3 className="text-sm font-semibold text-stone-950">Duration</h3>
        </div>
        <div className="px-4 py-6 text-sm text-stone-500">No duration data available yet.</div>
      </section>
    )
  }

  return (
    <section
      aria-label="Duration analysis"
      className="rounded-lg border border-stone-200 bg-white"
    >
      {(hasDuration || hasWordCount) && (
        <div className="px-3 py-3">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-3 text-[11px] text-stone-400">
              <span className="flex items-center gap-1">
                <span className="inline-block size-2 rounded-sm bg-stone-900" aria-hidden="true" />
                Primary
              </span>
              <span className="flex items-center gap-1">
                <span className="inline-block size-2 rounded-sm bg-stone-400" aria-hidden="true" />
                Shadow
              </span>
              {hasDuration && (
                <>
                  <span className="flex items-center gap-1">
                    <span
                      className="inline-block h-0.5 w-3 rounded-full"
                      style={{ backgroundColor: KDE_STROKE }}
                      aria-hidden="true"
                    />
                    KDE
                  </span>
                  <span className="flex items-center gap-1">
                    <svg width={14} height={8} className="shrink-0 text-sky-500" aria-hidden="true">
                      <line
                        x1="0"
                        y1="4"
                        x2="14"
                        y2="4"
                        stroke="currentColor"
                        strokeWidth={1.5}
                        strokeDasharray="3 2"
                      />
                    </svg>
                    Normal
                  </span>
                </>
              )}
            </div>
            <span className="text-xs text-stone-400">{validCount} traces</span>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {hasDuration && (
              <div>
                <p className="mb-1 text-[11px] font-medium uppercase tracking-wide text-stone-700">
                  Time taken
                </p>
                <div className="flex flex-col gap-2 sm:flex-row sm:items-stretch sm:gap-3">
                  <div
                    className="min-h-28 min-w-0 flex-1"
                    role="img"
                    aria-label="Duration histogram with kernel density and normal fit"
                  >
                    <ResponsiveContainer width="100%" height={112}>
                      <ComposedChart data={durationBins} margin={{ top: 4, right: 2, bottom: 0, left: 0 }}>
                        <XAxis
                          dataKey="binLabel"
                          axisLine={false}
                          tickLine={false}
                          tick={{ fill: '#78716c', fontSize: 9 }}
                          interval={0}
                          angle={-25}
                          textAnchor="end"
                          height={36}
                        />
                        <YAxis
                          allowDecimals={false}
                          axisLine={false}
                          tickLine={false}
                          tick={{ fill: '#78716c', fontSize: 9 }}
                          width={18}
                        />
                        <Tooltip cursor={{ fill: '#f5f5f4' }} content={<DurationTooltip />} />
                        <Bar dataKey="primaryCount" stackId="a" fill={PRIMARY_FILL} />
                        <Bar dataKey="shadowCount" stackId="a" fill={SHADOW_FILL} radius={[3, 3, 0, 0]} />
                        <Line
                          type="monotone"
                          dataKey="kdeCount"
                          stroke={KDE_STROKE}
                          strokeWidth={2}
                          strokeOpacity={0.55}
                          dot={false}
                          isAnimationActive={false}
                        />
                        <Line
                          type="monotone"
                          dataKey="normalFitCount"
                          stroke={NORMAL_FIT_STROKE}
                          strokeWidth={1.75}
                          strokeOpacity={0.45}
                          strokeDasharray="4 3"
                          dot={false}
                          isAnimationActive={false}
                        />
                      </ComposedChart>
                    </ResponsiveContainer>
                  </div>
                  <aside
                    aria-label="Duration statistics"
                    className="shrink-0 rounded-md border border-stone-100 bg-stone-50/80 px-3 py-2 sm:w-[7.25rem]"
                  >
                    <p className="text-[10px] font-medium uppercase tracking-wide text-stone-400">
                      Duration
                    </p>
                    <dl className="mt-2 space-y-2 text-xs text-stone-600">
                      <div>
                        <dt className="text-[10px] font-medium uppercase tracking-wide text-stone-400">
                          Min
                        </dt>
                        <dd className="mt-0.5 font-mono text-sm font-semibold text-stone-800">
                          {formatDuration(durationStats.min)}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[10px] font-medium uppercase tracking-wide text-stone-400">
                          Median
                        </dt>
                        <dd className="mt-0.5 font-mono text-sm font-semibold text-stone-800">
                          {formatDuration(durationStats.median)}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[10px] font-medium uppercase tracking-wide text-stone-400">
                          Max
                        </dt>
                        <dd className="mt-0.5 font-mono text-sm font-semibold text-stone-800">
                          {formatDuration(durationStats.max)}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[10px] font-medium uppercase tracking-wide text-stone-400">
                          Std dev
                        </dt>
                        <dd className="mt-0.5 font-mono text-sm font-semibold text-stone-800">
                          {formatDuration(durationStats.stdDev)}
                        </dd>
                      </div>
                    </dl>
                  </aside>
                </div>
              </div>
            )}

            {hasWordCount && (
              <div>
                <p className="mb-1 text-[11px] font-medium uppercase tracking-wide text-stone-700">
                  Word Count
                </p>
                <div className="h-28 w-full" role="img" aria-label="Word count histogram">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={wordCountBins} margin={{ top: 2, right: 4, bottom: 0, left: 0 }}>
                      <XAxis
                        dataKey="binLabel"
                        axisLine={false}
                        tickLine={false}
                        tick={{ fill: '#78716c', fontSize: 9 }}
                        interval={0}
                        height={20}
                      />
                      <YAxis
                        allowDecimals={false}
                        axisLine={false}
                        tickLine={false}
                        tick={{ fill: '#78716c', fontSize: 9 }}
                        width={18}
                      />
                      <Tooltip cursor={{ fill: '#f5f5f4' }} content={<WordCountTooltip />} />
                      <Bar dataKey="primaryCount" stackId="a" fill={PRIMARY_FILL} />
                      <Bar dataKey="shadowCount" stackId="a" fill={SHADOW_FILL} radius={[3, 3, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  )
}

export default DurationChart
