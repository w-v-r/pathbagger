import { useMemo } from 'react'

import { groupResponses, type BagResult } from './analysis'

type ResponseDiversityProps = {
  results: BagResult[]
}

const EMPTY_RESPONSE_LABEL = 'Empty response'
const PREVIEW_CHARACTER_LIMIT = 180

const truncatePreview = (text: string) => {
  if (!text) {
    return EMPTY_RESPONSE_LABEL
  }

  if (text.length <= PREVIEW_CHARACTER_LIMIT) {
    return text
  }

  return `${text.slice(0, PREVIEW_CHARACTER_LIMIT).trimEnd()}...`
}

const ResponseDiversity = ({ results }: ResponseDiversityProps) => {
  const responseGroups = useMemo(() => groupResponses(results), [results])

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
      </div>

      <div className="px-4 py-4">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h4 className="text-xs font-medium uppercase tracking-wide text-stone-400">Response Groups</h4>
          <span className="text-xs text-stone-400">Normalized matches</span>
        </div>

        <div className="space-y-3">
          {responseGroups.map((group) => (
            <article
              key={`${group.normalizedText}-${group.traceLabels.join(',')}`}
              className="rounded-lg border border-stone-200 bg-stone-50/60 px-3 py-3"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-medium text-stone-600">{group.traceLabels.join(', ')}</p>
                  <p className="mt-2 whitespace-pre-wrap break-words font-mono text-xs leading-5 text-stone-700">
                    {truncatePreview(group.normalizedText)}
                  </p>
                </div>
                <span className="rounded-full bg-stone-900 px-2 py-1 text-[11px] font-semibold text-white">
                  x{group.count}
                </span>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  )
}

export default ResponseDiversity
