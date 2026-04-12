import { useMemo, useState } from 'react'

import { groupResponses, type BagResult } from './analysis'

type ResponseDiversityProps = {
  results: BagResult[]
}

const EMPTY_RESPONSE_LABEL = 'Empty response'
const PREVIEW_CHARACTER_LIMIT = 180
const VISIBLE_LEGEND_GROUPS = 4
const GROUP_COLOR_CLASSES = [
  {
    segment: 'bg-sky-500 hover:bg-sky-600 focus-visible:bg-sky-600',
    badge: 'bg-sky-50 text-sky-700 ring-sky-200',
    swatch: 'bg-sky-500',
  },
  {
    segment: 'bg-violet-500 hover:bg-violet-600 focus-visible:bg-violet-600',
    badge: 'bg-violet-50 text-violet-700 ring-violet-200',
    swatch: 'bg-violet-500',
  },
  {
    segment: 'bg-emerald-500 hover:bg-emerald-600 focus-visible:bg-emerald-600',
    badge: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
    swatch: 'bg-emerald-500',
  },
  {
    segment: 'bg-amber-500 hover:bg-amber-600 focus-visible:bg-amber-600',
    badge: 'bg-amber-50 text-amber-700 ring-amber-200',
    swatch: 'bg-amber-500',
  },
  {
    segment: 'bg-rose-500 hover:bg-rose-600 focus-visible:bg-rose-600',
    badge: 'bg-rose-50 text-rose-700 ring-rose-200',
    swatch: 'bg-rose-500',
  },
  {
    segment: 'bg-cyan-500 hover:bg-cyan-600 focus-visible:bg-cyan-600',
    badge: 'bg-cyan-50 text-cyan-700 ring-cyan-200',
    swatch: 'bg-cyan-500',
  },
] as const

const truncatePreview = (text: string) => {
  if (!text) {
    return EMPTY_RESPONSE_LABEL
  }

  if (text.length <= PREVIEW_CHARACTER_LIMIT) {
    return text
  }

  return `${text.slice(0, PREVIEW_CHARACTER_LIMIT).trimEnd()}...`
}

const formatPercentage = (count: number, total: number) => {
  if (total === 0) {
    return '0%'
  }

  const percentage = (count / total) * 100

  if (percentage >= 10 || Number.isInteger(percentage)) {
    return `${Math.round(percentage)}%`
  }

  return `${percentage.toFixed(1)}%`
}

const getGroupColorClass = (groupIndex: number) =>
  GROUP_COLOR_CLASSES[groupIndex % GROUP_COLOR_CLASSES.length]

const ResponseDiversity = ({ results }: ResponseDiversityProps) => {
  const [selectedGroupIndex, setSelectedGroupIndex] = useState<number | null>(null)
  const [hoveredGroupIndex, setHoveredGroupIndex] = useState<number | null>(null)
  const responseGroups = useMemo(() => groupResponses(results), [results])
  const dominantGroup = responseGroups[0] ?? null
  const visibleGroups = responseGroups.slice(0, VISIBLE_LEGEND_GROUPS)
  const hiddenGroupCount = Math.max(0, responseGroups.length - visibleGroups.length)
  const activeGroupIndex = hoveredGroupIndex ?? selectedGroupIndex ?? 0
  const activeGroup = responseGroups[activeGroupIndex] ?? dominantGroup

  if (results.length === 0) {
    return (
      <section
        aria-label="Response diversity analysis"
        className="rounded-lg border border-stone-200 bg-white"
      >
        <div className="border-b border-stone-200 px-4 py-3">
          <h3 className="text-sm font-semibold text-stone-950">Response Diversity</h3>
        </div>
        <div className="px-4 py-6 text-sm text-stone-500">No successful responses available yet.</div>
      </section>
    )
  }

  return (
    <section
      aria-label="Response diversity analysis"
      className="rounded-lg border border-stone-200 bg-white"
    >
      <div className="border-b border-stone-200 px-4 py-3">
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-sm font-semibold text-stone-950">Response Diversity</h3>
          <span className="text-xs text-stone-400">
            {responseGroups.length} unique {responseGroups.length === 1 ? 'response' : 'responses'}
          </span>
        </div>
        <p className="mt-1 text-xs text-stone-500">
          {responseGroups.length} unique {responseGroups.length === 1 ? 'response' : 'responses'} across{' '}
          {results.length} {results.length === 1 ? 'trace' : 'traces'}
        </p>
        {dominantGroup ? (
          <p className="mt-2 text-xs text-stone-600">
            Most common response appears in {formatPercentage(dominantGroup.count, results.length)} of traces.
          </p>
        ) : null}
      </div>

      <div className="space-y-4 px-4 py-4">
        <div>
          <div className="mb-3 flex items-center justify-between gap-3">
            <h4 className="text-xs font-medium uppercase tracking-wide text-stone-400">Distribution</h4>
            <span className="text-xs text-stone-400">Hover or click a segment</span>
          </div>

          <div
            aria-label="Response distribution"
            className="flex h-8 overflow-hidden rounded-full border border-stone-200 bg-stone-100"
            role="list"
          >
            {responseGroups.map((group, groupIndex) => {
              const colorClass = getGroupColorClass(groupIndex)
              const percentage = formatPercentage(group.count, results.length)
              const isSelected = selectedGroupIndex === groupIndex

              return (
                <button
                  key={`${group.normalizedText}-${group.traceLabels.join(',')}`}
                  aria-label={`${percentage} of traces: ${group.count} ${group.count === 1 ? 'trace' : 'traces'} (${group.traceLabels.join(', ')})`}
                  aria-pressed={isSelected}
                  className={`relative flex min-w-0 flex-1 items-center justify-center px-2 text-[11px] font-semibold text-white transition focus-visible:z-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-900/30 ${colorClass.segment}`}
                  onBlur={() => {
                    setHoveredGroupIndex((currentIndex) => (currentIndex === groupIndex ? null : currentIndex))
                  }}
                  onClick={() => {
                    setSelectedGroupIndex((currentIndex) => (currentIndex === groupIndex ? null : groupIndex))
                  }}
                  onFocus={() => {
                    setHoveredGroupIndex(groupIndex)
                  }}
                  onMouseEnter={() => {
                    setHoveredGroupIndex(groupIndex)
                  }}
                  onMouseLeave={() => {
                    setHoveredGroupIndex((currentIndex) => (currentIndex === groupIndex ? null : currentIndex))
                  }}
                  role="listitem"
                  style={{ flexGrow: group.count, flexBasis: 0 }}
                  type="button"
                >
                  <span className="truncate">{percentage}</span>
                </button>
              )
            })}
          </div>
        </div>

        <div className="space-y-2">
          {visibleGroups.map((group, groupIndex) => {
            const colorClass = getGroupColorClass(groupIndex)
            const isSelected = selectedGroupIndex === groupIndex

            return (
              <button
                key={`${group.normalizedText}-${group.traceLabels.join(',')}-legend`}
                aria-label={`Show response group for ${group.traceLabels.join(', ')}`}
                className="flex w-full items-center justify-between gap-3 rounded-lg border border-stone-200 px-3 py-2 text-left transition hover:bg-stone-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-900/10"
                onBlur={() => {
                  setHoveredGroupIndex((currentIndex) => (currentIndex === groupIndex ? null : currentIndex))
                }}
                onClick={() => {
                  setSelectedGroupIndex((currentIndex) => (currentIndex === groupIndex ? null : groupIndex))
                }}
                onFocus={() => {
                  setHoveredGroupIndex(groupIndex)
                }}
                onMouseEnter={() => {
                  setHoveredGroupIndex(groupIndex)
                }}
                onMouseLeave={() => {
                  setHoveredGroupIndex((currentIndex) => (currentIndex === groupIndex ? null : currentIndex))
                }}
                type="button"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span aria-hidden="true" className={`size-2.5 shrink-0 rounded-full ${colorClass.swatch}`} />
                  <div className="min-w-0">
                    <p className="truncate text-xs font-medium text-stone-700">
                      {formatPercentage(group.count, results.length)} | {group.count}{' '}
                      {group.count === 1 ? 'trace' : 'traces'}
                    </p>
                    <p className="truncate text-xs text-stone-500">{group.traceLabels.join(', ')}</p>
                  </div>
                </div>
                {isSelected ? (
                  <span
                    className={`rounded-full px-2 py-1 text-[11px] font-medium ring-1 ${colorClass.badge}`}
                  >
                    Pinned
                  </span>
                ) : null}
              </button>
            )
          })}

          {hiddenGroupCount > 0 ? (
            <div className="rounded-lg border border-dashed border-stone-200 px-3 py-2 text-xs text-stone-500">
              +{hiddenGroupCount} more {hiddenGroupCount === 1 ? 'response group' : 'response groups'}
            </div>
          ) : null}
        </div>

        {activeGroup ? (
          <article className="rounded-lg border border-stone-200 bg-stone-50/70 px-3 py-3">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h5 className="text-xs font-semibold uppercase tracking-wide text-stone-500">
                    {selectedGroupIndex !== null && selectedGroupIndex === activeGroupIndex
                      ? 'Pinned selection'
                      : hoveredGroupIndex !== null && hoveredGroupIndex === activeGroupIndex
                        ? 'Previewing response'
                        : 'Most common response'}
                  </h5>
                  <span className="rounded-full bg-white px-2 py-1 text-[11px] font-medium text-stone-600 ring-1 ring-stone-200">
                    {formatPercentage(activeGroup.count, results.length)}
                  </span>
                </div>
                <p className="mt-2 text-xs font-medium text-stone-600">{activeGroup.traceLabels.join(', ')}</p>
                <p className="mt-2 whitespace-pre-wrap break-words font-mono text-xs leading-5 text-stone-700">
                  {truncatePreview(activeGroup.originalTexts[0] ?? activeGroup.normalizedText)}
                </p>
              </div>

              <div className="shrink-0 text-right">
                <p className="text-lg font-semibold text-stone-950">{activeGroup.count}</p>
                <p className="text-[11px] uppercase tracking-wide text-stone-400">
                  {activeGroup.count === 1 ? 'Trace' : 'Traces'}
                </p>
              </div>
            </div>

            {selectedGroupIndex !== null ? (
              <div className="mt-3 flex justify-end">
                <button
                  className="text-xs font-medium text-stone-500 transition hover:text-stone-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-900/10"
                  onClick={() => {
                    setSelectedGroupIndex(null)
                  }}
                  type="button"
                >
                  Clear pinned selection
                </button>
              </div>
            ) : null}
          </article>
        ) : null}
      </div>
    </section>
  )
}

export default ResponseDiversity
