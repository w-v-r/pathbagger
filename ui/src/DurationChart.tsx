import { useMemo } from 'react'
import {
  Bar,
  BarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'

import { type BagResult, computeDurationStats, computeHistogramBins, type HistogramBin } from './analysis'

type DurationChartProps = {
  results: BagResult[]
  lengthResults: BagResult[]
}

type BinTooltipProps = {
  active?: boolean
  payload?: Array<{ payload?: HistogramBin & { binLabel: string } }>
  unitLabel?: string
}

const PRIMARY_FILL = '#1c1917'
const SHADOW_FILL = '#a8a29e'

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

const formatLengthBinLabel = (bin: HistogramBin) => {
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

const BinTooltip = ({ active, payload, unitLabel }: BinTooltipProps) => {
  if (!active || !payload?.length) return null

  const bin = payload[0]?.payload

  if (!bin) return null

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
      </dl>
    </div>
  )
}

const DurationTooltip = (props: BinTooltipProps) => <BinTooltip {...props} />
const LengthTooltip = (props: BinTooltipProps) => <BinTooltip {...props} unitLabel="words" />

const DurationChart = ({ results, lengthResults }: DurationChartProps) => {
  const validCount = useMemo(
    () => results.filter((r) => Number.isFinite(r.duration_ms)).length,
    [results],
  )

  const durationStats = useMemo(() => computeDurationStats(results), [results])

  const durationBins = useMemo(() => {
    const values = results
      .filter((r) => Number.isFinite(r.duration_ms))
      .map((r) => ({ value: r.duration_ms, isPrimary: r.is_primary }))

    return computeHistogramBins(values).map((bin) => ({
      ...bin,
      binLabel: formatDurationBinLabel(bin),
    }))
  }, [results])

  const lengthBins = useMemo(() => {
    const values = lengthResults.map((r) => ({
      value: getWordCount(r.value ?? ''),
      isPrimary: r.is_primary,
    }))

    return computeHistogramBins(values).map((bin) => ({
      ...bin,
      binLabel: formatLengthBinLabel(bin),
    }))
  }, [lengthResults])

  const hasDuration = durationBins.length > 0
  const hasLength = lengthBins.length > 0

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
      <div className={`px-4 py-3 ${hasDuration || hasLength ? 'border-b border-stone-200' : ''}`}>
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-sm font-semibold text-stone-950">Metrics</h3>
          <span className="text-xs text-stone-400">{validCount} traces</span>
        </div>

        <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-xs text-stone-500 sm:grid-cols-4">
          <div>
            <dt className="font-medium uppercase tracking-wide text-stone-400">Min</dt>
            <dd className="mt-1 font-mono text-sm font-semibold text-stone-800">
              {formatDuration(durationStats.min)}
            </dd>
          </div>
          <div>
            <dt className="font-medium uppercase tracking-wide text-stone-400">Median</dt>
            <dd className="mt-1 font-mono text-sm font-semibold text-stone-800">
              {formatDuration(durationStats.median)}
            </dd>
          </div>
          <div>
            <dt className="font-medium uppercase tracking-wide text-stone-400">Max</dt>
            <dd className="mt-1 font-mono text-sm font-semibold text-stone-800">
              {formatDuration(durationStats.max)}
            </dd>
          </div>
          <div>
            <dt className="font-medium uppercase tracking-wide text-stone-400">Std Dev</dt>
            <dd className="mt-1 font-mono text-sm font-semibold text-stone-800">
              {formatDuration(durationStats.stdDev)}
            </dd>
          </div>
        </dl>
      </div>

      {(hasDuration || hasLength) && (
        <div className="px-3 py-3">
          <div className="mb-2 flex items-center gap-3 text-[11px] text-stone-400">
            <span className="flex items-center gap-1">
              <span className="inline-block size-2 rounded-sm bg-stone-900" aria-hidden="true" />
              Primary
            </span>
            <span className="flex items-center gap-1">
              <span className="inline-block size-2 rounded-sm bg-stone-400" aria-hidden="true" />
              Shadow
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {hasDuration && (
              <div>
                <p className="mb-1 text-[11px] font-medium uppercase tracking-wide text-stone-400">Duration</p>
                <div className="h-28 w-full" role="img" aria-label="Duration histogram">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={durationBins} margin={{ top: 2, right: 4, bottom: 0, left: 0 }}>
                      <XAxis
                        dataKey="binLabel"
                        axisLine={false}
                        tickLine={false}
                        tick={{ fill: '#78716c', fontSize: 9 }}
                        interval={0}
                        angle={-25}
                        textAnchor="end"
                        height={32}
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
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}

            {hasLength && (
              <div>
                <p className="mb-1 text-[11px] font-medium uppercase tracking-wide text-stone-400">
                  Length <span className="normal-case text-stone-300">(words)</span>
                </p>
                <div className="h-28 w-full" role="img" aria-label="Word count histogram">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={lengthBins} margin={{ top: 2, right: 4, bottom: 0, left: 0 }}>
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
                      <Tooltip cursor={{ fill: '#f5f5f4' }} content={<LengthTooltip />} />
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
