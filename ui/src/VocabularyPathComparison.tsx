import { useMemo, useState } from 'react'

import { type BagResult } from './analysis'
import {
  buildVocabularyPathData,
  type FullVocabularyMatrix,
  getStepNodeKey,
  type GlobalWordNode,
  type StepVocabularyNode,
  type VocabularyTracePath,
} from './vocabularyPaths'

type VocabularyPathComparisonProps = {
  results: BagResult[]
}

type ComparisonTab = 'stepExact' | 'stepGlobal' | 'globalProjection' | 'fullVector'

type PositionedNode = {
  x: number
  y: number
  width: number
  height: number
}

type StepGraphProps = {
  traces: VocabularyTracePath[]
  steps: Array<{
    stepIndex: number
    nodes: StepVocabularyNode[]
  }>
  activeSelection: boolean
  selectedNodeKey: string | null
  selectedTraceId: string | null
  highlightedTraceIds: Set<string>
  highlightedNodeKeys: Set<string>
  selectedWord: string | null
  mode: 'exact' | 'global'
  onSelectTrace: (traceId: string) => void
  onSelectNode: (node: StepVocabularyNode) => void
}

type GlobalProjectionProps = {
  traces: VocabularyTracePath[]
  globalWords: GlobalWordNode[]
  maxStepCount: number
  activeSelection: boolean
  selectedTraceId: string | null
  selectedWord: string | null
  highlightedTraceIds: Set<string>
  highlightedNodeKeys: Set<string>
  onSelectTrace: (traceId: string) => void
  onSelectWord: (word: string) => void
}

type FullVocabularyVectorGraphProps = {
  traces: VocabularyTracePath[]
  matrix: FullVocabularyMatrix
  activeSelection: boolean
  selectedNodeKey: string | null
  selectedTraceId: string | null
  highlightedTraceIds: Set<string>
  highlightedNodeKeys: Set<string>
  onSelectTrace: (traceId: string) => void
  onSelectNode: (node: StepVocabularyNode) => void
}

type SelectionPanelProps = {
  activeTab: ComparisonTab
  traces: VocabularyTracePath[]
  highlightedTraceIds: Set<string>
  selectedTrace: VocabularyTracePath | null
  selectedStepNode: StepVocabularyNode | null
  selectedGlobalWord: GlobalWordNode | null
  onSelectTrace: (traceId: string) => void
  onClearSelection: () => void
}

type TabDefinition = {
  id: ComparisonTab
  label: string
  description: string
}

const tabs: TabDefinition[] = [
  {
    id: 'stepExact',
    label: 'Step Lattice (Exact)',
    description: 'Click a node to match only that word at that exact response position.',
  },
  {
    id: 'stepGlobal',
    label: 'Step Lattice (Global Word)',
    description: 'Keep the same step layout, but match the clicked word across all positions.',
  },
  {
    id: 'globalProjection',
    label: 'Global Vocabulary Projection',
    description: 'Merge the same normalized word across positions to inspect cross-step reuse.',
  },
  {
    id: 'fullVector',
    label: 'Full Vocabulary Vector',
    description: 'Repeat the full vocabulary in every step column to inspect exact row-stable paths.',
  },
]

const STEP_COLUMN_WIDTH = 160
const STEP_NODE_WIDTH = 112
const STEP_NODE_HEIGHT = 28
const STEP_NODE_GAP = 10
const STEP_GRAPH_PADDING_X = 56
const STEP_GRAPH_PADDING_TOP = 58
const STEP_GRAPH_PADDING_BOTTOM = 36
const GLOBAL_NODE_WIDTH = 120
const GLOBAL_NODE_HEIGHT = 30
const GLOBAL_NODE_GAP = 12
const GLOBAL_PADDING_X = 72
const GLOBAL_PADDING_TOP = 52
const GLOBAL_PADDING_BOTTOM = 40
const DENSE_PROJECTION_TRACE_LIMIT = 80
const DENSE_PROJECTION_WORD_LIMIT = 160
const FULL_VECTOR_COLUMN_WIDTH = 82
const FULL_VECTOR_CELL_WIDTH = 58
const FULL_VECTOR_ROW_HEIGHT = 18
const FULL_VECTOR_ROW_GAP = 4
const FULL_VECTOR_LABEL_WIDTH = 176
const FULL_VECTOR_PADDING_LEFT = 18
const FULL_VECTOR_PADDING_RIGHT = 24
const FULL_VECTOR_PADDING_TOP = 58
const FULL_VECTOR_PADDING_BOTTOM = 24
const FULL_VECTOR_LABEL_WARNING_WORD_LIMIT = 90

const getFullVectorLabelInterval = (rowCount: number) => {
  if (rowCount > 160) {
    return 4
  }

  if (rowCount > 90) {
    return 2
  }

  return 1
}

const compareTraceOrder = (leftTrace: VocabularyTracePath, rightTrace: VocabularyTracePath) => {
  if (leftTrace.isPrimary !== rightTrace.isPrimary) {
    return leftTrace.isPrimary ? -1 : 1
  }

  return leftTrace.index - rightTrace.index
}

const getTraceNodeKeys = (trace: VocabularyTracePath) =>
  trace.words.map((word, stepIndex) => getStepNodeKey(stepIndex, word))

const getSelectionAccent = (selectedTraceId: string | null) =>
  selectedTraceId ? '#2563eb' : '#d97706'

const getWordPreview = (word: string, limit = 15) => {
  if (word.length <= limit) {
    return word
  }

  return `${word.slice(0, limit - 1)}…`
}

const getStepLabel = (stepIndex: number) => `Step ${stepIndex + 1}`

const formatStepIndexes = (stepIndexes: number[]) => stepIndexes.map((stepIndex) => stepIndex + 1).join(', ')

const VocabularyPathComparison = ({ results }: VocabularyPathComparisonProps) => {
  const [activeTab, setActiveTab] = useState<ComparisonTab>('stepExact')
  const [selectedTraceId, setSelectedTraceId] = useState<string | null>(null)
  const [selectedNodeKey, setSelectedNodeKey] = useState<string | null>(null)
  const [selectedWord, setSelectedWord] = useState<string | null>(null)

  const data = useMemo(() => buildVocabularyPathData(results), [results])

  const selectedTrace = useMemo(
    () => data.traces.find((trace) => trace.traceId === selectedTraceId) ?? null,
    [data.traces, selectedTraceId],
  )

  const selectedStepNode = useMemo(
    () => data.stepGraph.nodes.find((node) => node.nodeKey === selectedNodeKey) ?? null,
    [data.stepGraph.nodes, selectedNodeKey],
  )

  const selectedGlobalWord = useMemo(
    () => data.globalWords.find((wordNode) => wordNode.word === selectedWord) ?? null,
    [data.globalWords, selectedWord],
  )

  const highlightedTraceIds = useMemo(() => {
    if (selectedTraceId) {
      return new Set([selectedTraceId])
    }

    if ((activeTab === 'stepExact' || activeTab === 'fullVector') && selectedStepNode) {
      return new Set(selectedStepNode.traceIds)
    }

    if (selectedGlobalWord) {
      return new Set(selectedGlobalWord.traceIds)
    }

    return new Set<string>()
  }, [activeTab, selectedGlobalWord, selectedStepNode, selectedTraceId])

  const highlightedNodeKeys = useMemo(() => {
    if (selectedTrace) {
      return new Set(getTraceNodeKeys(selectedTrace))
    }

    if (highlightedTraceIds.size === 0) {
      return new Set<string>()
    }

    const matchedNodeKeys = new Set<string>()

    data.traces.forEach((trace) => {
      if (!highlightedTraceIds.has(trace.traceId)) {
        return
      }

      getTraceNodeKeys(trace).forEach((nodeKey) => matchedNodeKeys.add(nodeKey))
    })

    return matchedNodeKeys
  }, [data.traces, highlightedTraceIds, selectedTrace])

  const isProjectionTooDense =
    data.traces.length > DENSE_PROJECTION_TRACE_LIMIT || data.globalWords.length > DENSE_PROJECTION_WORD_LIMIT
  const hasActiveSelection = selectedTraceId !== null || selectedNodeKey !== null || selectedWord !== null

  const handleClearSelection = () => {
    setSelectedTraceId(null)
    setSelectedNodeKey(null)
    setSelectedWord(null)
  }

  const handleSelectTrace = (traceId: string) => {
    setSelectedTraceId((currentTraceId) => (currentTraceId === traceId ? null : traceId))
    setSelectedNodeKey(null)
    setSelectedWord(null)
  }

  const handleSelectStepNode = (node: StepVocabularyNode) => {
    setSelectedTraceId(null)

    if (activeTab === 'stepGlobal') {
      setSelectedWord((currentWord) => (currentWord === node.word ? null : node.word))
      setSelectedNodeKey(null)
      return
    }

    setSelectedWord(null)
    setSelectedNodeKey((currentNodeKey) => (currentNodeKey === node.nodeKey ? null : node.nodeKey))
  }

  const handleSelectGlobalWord = (word: string) => {
    setSelectedTraceId(null)
    setSelectedNodeKey(null)
    setSelectedWord((currentWord) => (currentWord === word ? null : word))
  }

  const handleSelectTab = (tabId: ComparisonTab) => {
    setActiveTab(tabId)
    setSelectedTraceId(null)
    setSelectedNodeKey(null)
    setSelectedWord(null)
  }

  if (results.length === 0 || data.traces.length === 0) {
    return (
      <section
        aria-label="Vocabulary path comparison"
        className="rounded-lg border border-stone-200 bg-white"
      >
        <div className="border-b border-stone-200 px-4 py-3">
          <h3 className="text-sm font-semibold text-stone-950">Vocabulary Paths</h3>
          <p className="mt-1 text-xs text-stone-500">
            Compare how successful responses travel through normalized words.
          </p>
        </div>
        <div className="px-4 py-6 text-sm text-stone-500">No successful responses available yet.</div>
      </section>
    )
  }

  return (
    <section
      aria-label="Vocabulary path comparison"
      className="rounded-lg border border-stone-200 bg-white"
    >
      <div className="border-b border-stone-200 px-4 py-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-stone-950">Vocabulary Paths</h3>
            <p className="mt-1 text-xs text-stone-500">
              Compare step-indexed and merged-word views of the same normalized trace set.
            </p>
          </div>
          <div className="text-right text-xs text-stone-400">
            <p>{data.traces.length} traces</p>
            <p>{data.uniqueWordCount} unique words</p>
          </div>
        </div>
      </div>

      <div className="border-b border-stone-200 px-4 py-3">
        <div
          role="tablist"
          aria-label="Vocabulary path comparison views"
          className="flex flex-wrap gap-2"
        >
          {tabs.map((tab) => {
            const isSelected = activeTab === tab.id

            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                aria-controls={`vocabulary-tab-panel-${tab.id}`}
                tabIndex={0}
                onClick={() => handleSelectTab(tab.id)}
                className={`rounded-full border px-3 py-1.5 text-xs font-medium transition focus:outline-none focus:ring-2 focus:ring-stone-300 ${
                  isSelected
                    ? 'border-stone-900 bg-stone-900 text-white'
                    : 'border-stone-200 bg-white text-stone-600 hover:border-stone-300 hover:text-stone-800'
                }`}
              >
                {tab.label}
              </button>
            )
          })}
        </div>
        <p className="mt-2 text-xs text-stone-500">
          {tabs.find((tab) => tab.id === activeTab)?.description}
        </p>
      </div>

      <div className="grid gap-6 px-4 py-4 xl:grid-cols-[minmax(0,2fr)_20rem]">
        <div
          id={`vocabulary-tab-panel-${activeTab}`}
          role="tabpanel"
          aria-label={tabs.find((tab) => tab.id === activeTab)?.label}
          className="min-w-0"
        >
          {data.stepGraph.maxStepCount <= 1 ? (
            <div className="mb-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
              Only one word position is available across the current responses, so path structure is limited.
            </div>
          ) : null}

          {activeTab === 'stepExact' ? (
            <StepLatticeGraph
              traces={data.traces}
              steps={data.stepGraph.steps}
              activeSelection={hasActiveSelection}
              selectedNodeKey={selectedNodeKey}
              selectedTraceId={selectedTraceId}
              highlightedTraceIds={highlightedTraceIds}
              highlightedNodeKeys={highlightedNodeKeys}
              selectedWord={selectedWord}
              mode="exact"
              onSelectTrace={handleSelectTrace}
              onSelectNode={handleSelectStepNode}
            />
          ) : null}

          {activeTab === 'stepGlobal' ? (
            <StepLatticeGraph
              traces={data.traces}
              steps={data.stepGraph.steps}
              activeSelection={hasActiveSelection}
              selectedNodeKey={selectedNodeKey}
              selectedTraceId={selectedTraceId}
              highlightedTraceIds={highlightedTraceIds}
              highlightedNodeKeys={highlightedNodeKeys}
              selectedWord={selectedWord}
              mode="global"
              onSelectTrace={handleSelectTrace}
              onSelectNode={handleSelectStepNode}
            />
          ) : null}

          {activeTab === 'globalProjection' ? (
            isProjectionTooDense ? (
              <div className="rounded-lg border border-stone-200 bg-stone-50/70 px-4 py-5 text-sm text-stone-600">
                This merged-word view is currently too dense to read clearly. Try one of the step-indexed tabs or
                narrow the trace set before using the global projection.
              </div>
            ) : (
              <GlobalProjectionGraph
                traces={data.traces}
                globalWords={data.globalWords}
                maxStepCount={data.stepGraph.maxStepCount}
                activeSelection={hasActiveSelection}
                selectedTraceId={selectedTraceId}
                selectedWord={selectedWord}
                highlightedTraceIds={highlightedTraceIds}
                highlightedNodeKeys={highlightedNodeKeys}
                onSelectTrace={handleSelectTrace}
                onSelectWord={handleSelectGlobalWord}
              />
            )
          ) : null}

          {activeTab === 'fullVector' ? (
            <FullVocabularyVectorGraph
              traces={data.traces}
              matrix={data.fullVocabularyMatrix}
              activeSelection={hasActiveSelection}
              selectedNodeKey={selectedNodeKey}
              selectedTraceId={selectedTraceId}
              highlightedTraceIds={highlightedTraceIds}
              highlightedNodeKeys={highlightedNodeKeys}
              onSelectTrace={handleSelectTrace}
              onSelectNode={handleSelectStepNode}
            />
          ) : null}
        </div>

        <SelectionPanel
          activeTab={activeTab}
          traces={data.traces}
          highlightedTraceIds={highlightedTraceIds}
          selectedTrace={selectedTrace}
          selectedStepNode={selectedStepNode}
          selectedGlobalWord={selectedGlobalWord}
          onSelectTrace={handleSelectTrace}
          onClearSelection={handleClearSelection}
        />
      </div>
    </section>
  )
}

const StepLatticeGraph = ({
  traces,
  steps,
  activeSelection,
  selectedNodeKey,
  selectedTraceId,
  highlightedTraceIds,
  highlightedNodeKeys,
  selectedWord,
  mode,
  onSelectTrace,
  onSelectNode,
}: StepGraphProps) => {
  const layout = useMemo(() => {
    const maxNodeCount = Math.max(1, ...steps.map((step) => step.nodes.length))
    const graphHeight =
      STEP_GRAPH_PADDING_TOP +
      maxNodeCount * STEP_NODE_HEIGHT +
      Math.max(0, maxNodeCount - 1) * STEP_NODE_GAP +
      STEP_GRAPH_PADDING_BOTTOM
    const graphWidth = STEP_GRAPH_PADDING_X * 2 + Math.max(1, steps.length) * STEP_COLUMN_WIDTH
    const positions = new Map<string, PositionedNode>()

    steps.forEach((step, columnIndex) => {
      const columnHeight =
        step.nodes.length * STEP_NODE_HEIGHT + Math.max(0, step.nodes.length - 1) * STEP_NODE_GAP
      const columnTop = STEP_GRAPH_PADDING_TOP + (graphHeight - STEP_GRAPH_PADDING_TOP - STEP_GRAPH_PADDING_BOTTOM - columnHeight) / 2
      const baseX = STEP_GRAPH_PADDING_X + columnIndex * STEP_COLUMN_WIDTH

      step.nodes.forEach((node, nodeIndex) => {
        positions.set(node.nodeKey, {
          x: baseX + (STEP_COLUMN_WIDTH - STEP_NODE_WIDTH) / 2,
          y: columnTop + nodeIndex * (STEP_NODE_HEIGHT + STEP_NODE_GAP),
          width: STEP_NODE_WIDTH,
          height: STEP_NODE_HEIGHT,
        })
      })
    })

    return {
      graphHeight,
      graphWidth,
      positions,
    }
  }, [steps])

  const sortedTraces = useMemo(
    () =>
      [...traces].sort((leftTrace, rightTrace) => {
        const leftSelected = leftTrace.traceId === selectedTraceId ? 1 : 0
        const rightSelected = rightTrace.traceId === selectedTraceId ? 1 : 0

        if (leftSelected !== rightSelected) {
          return leftSelected - rightSelected
        }

        return compareTraceOrder(leftTrace, rightTrace)
      }),
    [selectedTraceId, traces],
  )

  return (
    <div className="overflow-x-auto rounded-lg border border-stone-200 bg-stone-50/40">
      <svg
        width={layout.graphWidth}
        height={layout.graphHeight}
        role="img"
        aria-label={
          mode === 'exact'
            ? 'Step-indexed vocabulary lattice with exact node matching'
            : 'Step-indexed vocabulary lattice with global word matching'
        }
        className="min-w-full"
      >
        {steps.map((step, stepIndex) => {
          const baseX = STEP_GRAPH_PADDING_X + stepIndex * STEP_COLUMN_WIDTH + STEP_COLUMN_WIDTH / 2

          return (
            <g key={`step-${step.stepIndex}`}>
              <line
                x1={baseX}
                y1={STEP_GRAPH_PADDING_TOP - 18}
                x2={baseX}
                y2={layout.graphHeight - STEP_GRAPH_PADDING_BOTTOM + 8}
                stroke="#e7e5e4"
                strokeWidth={1}
              />
              <text
                x={baseX}
                y={26}
                textAnchor="middle"
                className="fill-stone-400 text-[11px] font-medium uppercase tracking-wide"
              >
                {getStepLabel(step.stepIndex)}
              </text>
              <text
                x={baseX}
                y={42}
                textAnchor="middle"
                className="fill-stone-400 text-[10px]"
              >
                {step.nodes.length} {step.nodes.length === 1 ? 'node' : 'nodes'}
              </text>
            </g>
          )
        })}

        {sortedTraces.map((trace) => {
          const points = trace.words
            .map((word, stepIndex) => {
              const position = layout.positions.get(getStepNodeKey(stepIndex, word))

              if (!position) {
                return null
              }

              return `${position.x + position.width / 2},${position.y + position.height / 2}`
            })
            .filter(Boolean)

          if (points.length === 0) {
            return null
          }

          const isSelected = selectedTraceId === trace.traceId
          const isMatched = highlightedTraceIds.has(trace.traceId)
          const accent = getSelectionAccent(selectedTraceId)
          const stroke = isSelected ? accent : isMatched ? accent : trace.isPrimary ? '#292524' : '#a8a29e'
          const strokeOpacity = !activeSelection ? 0.45 : isSelected ? 0.95 : isMatched ? 0.82 : 0.1
          const strokeWidth = isSelected ? 3.25 : isMatched ? 2.25 : 1.5

          return (
            <g key={trace.traceId}>
              <polyline
                points={points.join(' ')}
                fill="none"
                stroke="transparent"
                strokeWidth={14}
                tabIndex={0}
                role="button"
                aria-label={`Highlight path for ${trace.label}`}
                onClick={() => onSelectTrace(trace.traceId)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault()
                    onSelectTrace(trace.traceId)
                  }
                }}
              />
              <polyline
                points={points.join(' ')}
                fill="none"
                stroke={stroke}
                strokeOpacity={strokeOpacity}
                strokeWidth={strokeWidth}
                strokeLinejoin="round"
                strokeLinecap="round"
              />
            </g>
          )
        })}

        {steps.flatMap((step) =>
          step.nodes.map((node) => {
            const position = layout.positions.get(node.nodeKey)

            if (!position) {
              return null
            }

            const isSelected =
              (mode === 'exact' && selectedNodeKey === node.nodeKey) ||
              (mode === 'global' && selectedWord === node.word)
            const isHighlighted = highlightedNodeKeys.has(node.nodeKey)
            const isWordSelected = selectedWord === node.word
            const fill = isSelected
              ? '#f59e0b'
              : isWordSelected
                ? '#fde68a'
                : isHighlighted
                  ? '#fef3c7'
                  : '#ffffff'
            const stroke = isSelected ? '#d97706' : isHighlighted ? '#f59e0b' : '#d6d3d1'
            const opacity = !activeSelection ? 1 : isSelected ? 1 : isHighlighted ? 1 : 0.4

            return (
              <g
                key={node.nodeKey}
                role="button"
                tabIndex={0}
                aria-label={
                  mode === 'exact'
                    ? `${node.word} at ${getStepLabel(node.stepIndex)}, ${node.count} matching traces`
                    : `${node.word} in ${getStepLabel(node.stepIndex)}, click to match this word globally`
                }
                onClick={() => onSelectNode(node)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault()
                    onSelectNode(node)
                  }
                }}
                opacity={opacity}
              >
                <rect
                  x={position.x}
                  y={position.y}
                  rx={6}
                  ry={6}
                  width={position.width}
                  height={position.height}
                  fill={fill}
                  stroke={stroke}
                />
                <text
                  x={position.x + position.width / 2}
                  y={position.y + 12}
                  textAnchor="middle"
                  className="fill-stone-800 text-[11px] font-medium"
                >
                  {getWordPreview(node.word)}
                </text>
                <text
                  x={position.x + position.width / 2}
                  y={position.y + 23}
                  textAnchor="middle"
                  className="fill-stone-400 text-[10px]"
                >
                  {node.count} {node.count === 1 ? 'trace' : 'traces'}
                </text>
              </g>
            )
          }),
        )}
      </svg>
    </div>
  )
}

const GlobalProjectionGraph = ({
  traces,
  globalWords,
  maxStepCount,
  activeSelection,
  selectedTraceId,
  selectedWord,
  highlightedTraceIds,
  highlightedNodeKeys,
  onSelectTrace,
  onSelectWord,
}: GlobalProjectionProps) => {
  const layout = useMemo(() => {
    const sortedWords = [...globalWords].sort((leftWord, rightWord) => {
      if (rightWord.count !== leftWord.count) {
        return rightWord.count - leftWord.count
      }

      return leftWord.word.localeCompare(rightWord.word)
    })

    const usableWidth = Math.max(480, maxStepCount * 144)
    const graphWidth = GLOBAL_PADDING_X * 2 + usableWidth
    const graphHeight =
      GLOBAL_PADDING_TOP +
      sortedWords.length * GLOBAL_NODE_HEIGHT +
      Math.max(0, sortedWords.length - 1) * GLOBAL_NODE_GAP +
      GLOBAL_PADDING_BOTTOM
    const positions = new Map<string, PositionedNode>()

    sortedWords.forEach((wordNode, nodeIndex) => {
      const progress = maxStepCount <= 1 ? 0.5 : wordNode.averageStepIndex / Math.max(maxStepCount - 1, 1)

      positions.set(wordNode.word, {
        x: GLOBAL_PADDING_X + progress * usableWidth - GLOBAL_NODE_WIDTH / 2,
        y: GLOBAL_PADDING_TOP + nodeIndex * (GLOBAL_NODE_HEIGHT + GLOBAL_NODE_GAP),
        width: GLOBAL_NODE_WIDTH,
        height: GLOBAL_NODE_HEIGHT,
      })
    })

    return {
      sortedWords,
      graphWidth,
      graphHeight,
      usableWidth,
      positions,
    }
  }, [globalWords, maxStepCount])

  const sortedTraces = useMemo(
    () =>
      [...traces].sort((leftTrace, rightTrace) => {
        const leftSelected = leftTrace.traceId === selectedTraceId ? 1 : 0
        const rightSelected = rightTrace.traceId === selectedTraceId ? 1 : 0

        if (leftSelected !== rightSelected) {
          return leftSelected - rightSelected
        }

        return compareTraceOrder(leftTrace, rightTrace)
      }),
    [selectedTraceId, traces],
  )

  return (
    <div className="overflow-x-auto rounded-lg border border-stone-200 bg-stone-50/40">
      <svg
        width={layout.graphWidth}
        height={layout.graphHeight}
        role="img"
        aria-label="Global vocabulary projection with merged words across positions"
        className="min-w-full"
      >
        {Array.from({ length: Math.max(maxStepCount, 1) }, (_, stepIndex) => {
          const x =
            GLOBAL_PADDING_X +
            (maxStepCount <= 1 ? layout.usableWidth / 2 : (stepIndex / Math.max(maxStepCount - 1, 1)) * layout.usableWidth)

          return (
            <g key={`global-step-${stepIndex}`}>
              <line
                x1={x}
                y1={GLOBAL_PADDING_TOP - 18}
                x2={x}
                y2={layout.graphHeight - GLOBAL_PADDING_BOTTOM + 8}
                stroke="#ede9e7"
                strokeDasharray="3 4"
                strokeWidth={1}
              />
              <text
                x={x}
                y={26}
                textAnchor="middle"
                className="fill-stone-400 text-[11px] font-medium uppercase tracking-wide"
              >
                {getStepLabel(stepIndex)}
              </text>
            </g>
          )
        })}

        {sortedTraces.map((trace) => {
          const points = trace.words
            .map((word) => {
              const position = layout.positions.get(word)

              if (!position) {
                return null
              }

              return `${position.x + position.width / 2},${position.y + position.height / 2}`
            })
            .filter(Boolean)

          if (points.length === 0) {
            return null
          }

          const isSelected = selectedTraceId === trace.traceId
          const isMatched = highlightedTraceIds.has(trace.traceId)
          const accent = getSelectionAccent(selectedTraceId)
          const stroke = isSelected ? accent : isMatched ? accent : trace.isPrimary ? '#292524' : '#a8a29e'
          const strokeOpacity = !activeSelection ? 0.42 : isSelected ? 0.95 : isMatched ? 0.82 : 0.08
          const strokeWidth = isSelected ? 3.25 : isMatched ? 2.25 : 1.4

          return (
            <g key={trace.traceId}>
              <polyline
                points={points.join(' ')}
                fill="none"
                stroke="transparent"
                strokeWidth={14}
                tabIndex={0}
                role="button"
                aria-label={`Highlight path for ${trace.label}`}
                onClick={() => onSelectTrace(trace.traceId)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault()
                    onSelectTrace(trace.traceId)
                  }
                }}
              />
              <polyline
                points={points.join(' ')}
                fill="none"
                stroke={stroke}
                strokeOpacity={strokeOpacity}
                strokeWidth={strokeWidth}
                strokeLinejoin="round"
                strokeLinecap="round"
              />
            </g>
          )
        })}

        {layout.sortedWords.map((wordNode) => {
          const position = layout.positions.get(wordNode.word)

          if (!position) {
            return null
          }

          const isSelected = selectedWord === wordNode.word
          const relatedNodeKeys = wordNode.stepIndexes.map((stepIndex) => getStepNodeKey(stepIndex, wordNode.word))
          const isHighlighted = relatedNodeKeys.some((nodeKey) => highlightedNodeKeys.has(nodeKey))
          const fill = isSelected ? '#f59e0b' : isHighlighted ? '#fef3c7' : '#ffffff'
          const stroke = isSelected ? '#d97706' : isHighlighted ? '#f59e0b' : '#d6d3d1'
          const opacity = !activeSelection ? 1 : isSelected ? 1 : isHighlighted ? 1 : 0.4

          return (
            <g
              key={wordNode.word}
              role="button"
              tabIndex={0}
              aria-label={`${wordNode.word}, ${wordNode.count} visits across steps ${formatStepIndexes(wordNode.stepIndexes)}`}
              onClick={() => onSelectWord(wordNode.word)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault()
                  onSelectWord(wordNode.word)
                }
              }}
              opacity={opacity}
            >
              <rect
                x={position.x}
                y={position.y}
                rx={6}
                ry={6}
                width={position.width}
                height={position.height}
                fill={fill}
                stroke={stroke}
              />
              <text
                x={position.x + position.width / 2}
                y={position.y + 12}
                textAnchor="middle"
                className="fill-stone-800 text-[11px] font-medium"
              >
                {getWordPreview(wordNode.word)}
              </text>
              <text
                x={position.x + position.width / 2}
                y={position.y + 24}
                textAnchor="middle"
                className="fill-stone-400 text-[10px]"
              >
                {wordNode.count} visits
              </text>
            </g>
          )
        })}
      </svg>
    </div>
  )
}

const FullVocabularyVectorGraph = ({
  traces,
  matrix,
  activeSelection,
  selectedNodeKey,
  selectedTraceId,
  highlightedTraceIds,
  highlightedNodeKeys,
  onSelectTrace,
  onSelectNode,
}: FullVocabularyVectorGraphProps) => {
  const layout = useMemo(() => {
    const rowCount = matrix.vocabularyOrder.length
    const columnCount = Math.max(matrix.maxStepCount, 1)
    const graphWidth =
      FULL_VECTOR_PADDING_LEFT +
      FULL_VECTOR_LABEL_WIDTH +
      columnCount * FULL_VECTOR_COLUMN_WIDTH +
      FULL_VECTOR_PADDING_RIGHT
    const graphHeight =
      FULL_VECTOR_PADDING_TOP +
      rowCount * FULL_VECTOR_ROW_HEIGHT +
      Math.max(0, rowCount - 1) * FULL_VECTOR_ROW_GAP +
      FULL_VECTOR_PADDING_BOTTOM
    const positions = new Map<string, PositionedNode>()

    matrix.columns.forEach((column, columnIndex) => {
      column.cells.forEach((cell, rowIndex) => {
        positions.set(cell.nodeKey, {
          x:
            FULL_VECTOR_PADDING_LEFT +
            FULL_VECTOR_LABEL_WIDTH +
            columnIndex * FULL_VECTOR_COLUMN_WIDTH +
            (FULL_VECTOR_COLUMN_WIDTH - FULL_VECTOR_CELL_WIDTH) / 2,
          y: FULL_VECTOR_PADDING_TOP + rowIndex * (FULL_VECTOR_ROW_HEIGHT + FULL_VECTOR_ROW_GAP),
          width: FULL_VECTOR_CELL_WIDTH,
          height: FULL_VECTOR_ROW_HEIGHT,
        })
      })
    })

    return {
      graphWidth,
      graphHeight,
      positions,
      labelInterval: getFullVectorLabelInterval(rowCount),
    }
  }, [matrix])

  const sortedTraces = useMemo(
    () =>
      [...traces].sort((leftTrace, rightTrace) => {
        const leftSelected = leftTrace.traceId === selectedTraceId ? 1 : 0
        const rightSelected = rightTrace.traceId === selectedTraceId ? 1 : 0

        if (leftSelected !== rightSelected) {
          return leftSelected - rightSelected
        }

        return compareTraceOrder(leftTrace, rightTrace)
      }),
    [selectedTraceId, traces],
  )

  const shouldShowDenseNotice =
    matrix.vocabularyOrder.length > FULL_VECTOR_LABEL_WARNING_WORD_LIMIT || matrix.maxStepCount > 14
  const labelPreviewLimit = matrix.vocabularyOrder.length > 140 ? 12 : matrix.vocabularyOrder.length > 90 ? 15 : 20

  return (
    <div className="space-y-3">
      {shouldShowDenseNotice ? (
        <div className="rounded-lg border border-stone-200 bg-stone-50/70 px-3 py-2 text-xs text-stone-600">
          Dense inspection mode: the full matrix scales to fit the available width.
          {layout.labelInterval > 1
            ? ` Row labels are sampled every ${layout.labelInterval} rows to keep the matrix legible.`
            : ''}
        </div>
      ) : null}

      <div className="rounded-lg border border-stone-200 bg-stone-50/40">
        <svg
          viewBox={`0 0 ${layout.graphWidth} ${layout.graphHeight}`}
          role="img"
          aria-label="Full vocabulary vector matrix with repeated rows for each step"
          className="block h-auto w-full"
          preserveAspectRatio="xMinYMin meet"
        >
          {matrix.columns.map((column, columnIndex) => {
            const baseX =
              FULL_VECTOR_PADDING_LEFT +
              FULL_VECTOR_LABEL_WIDTH +
              columnIndex * FULL_VECTOR_COLUMN_WIDTH +
              FULL_VECTOR_COLUMN_WIDTH / 2
            const visitedCellCount = column.cells.filter((cell) => cell.isVisited).length

            return (
              <g key={`full-vector-step-${column.stepIndex}`}>
                <line
                  x1={baseX}
                  y1={FULL_VECTOR_PADDING_TOP - 16}
                  x2={baseX}
                  y2={layout.graphHeight - FULL_VECTOR_PADDING_BOTTOM + 6}
                  stroke="#e7e5e4"
                  strokeWidth={1}
                />
                <text
                  x={baseX}
                  y={26}
                  textAnchor="middle"
                  className="fill-stone-400 text-[11px] font-medium uppercase tracking-wide"
                >
                  {getStepLabel(column.stepIndex)}
                </text>
                <text
                  x={baseX}
                  y={42}
                  textAnchor="middle"
                  className="fill-stone-400 text-[10px]"
                >
                  {visitedCellCount} active
                </text>
              </g>
            )
          })}

          {matrix.vocabularyOrder.map((word, rowIndex) => {
            const rowY = FULL_VECTOR_PADDING_TOP + rowIndex * (FULL_VECTOR_ROW_HEIGHT + FULL_VECTOR_ROW_GAP)

            return (
              <g key={`full-vector-row-${word}`}>
                <line
                  x1={FULL_VECTOR_PADDING_LEFT + FULL_VECTOR_LABEL_WIDTH - 10}
                  y1={rowY + FULL_VECTOR_ROW_HEIGHT / 2}
                  x2={layout.graphWidth - FULL_VECTOR_PADDING_RIGHT}
                  y2={rowY + FULL_VECTOR_ROW_HEIGHT / 2}
                  stroke="#f5f5f4"
                  strokeWidth={1}
                />
              </g>
            )
          })}

          {matrix.columns.flatMap((column) =>
            column.cells.map((cell) => {
              const position = layout.positions.get(cell.nodeKey)

              if (!position) {
                return null
              }

              return (
                <rect
                  key={`matrix-cell-base-${cell.nodeKey}`}
                  x={position.x}
                  y={position.y}
                  rx={4}
                  ry={4}
                  width={position.width}
                  height={position.height}
                  fill={cell.isVisited ? '#f5f5f4' : '#fafaf9'}
                  stroke="#e7e5e4"
                />
              )
            }),
          )}

          {sortedTraces.map((trace) => {
            const points = trace.words
              .map((word, stepIndex) => {
                const position = layout.positions.get(getStepNodeKey(stepIndex, word))

                if (!position) {
                  return null
                }

                return `${position.x + position.width / 2},${position.y + position.height / 2}`
              })
              .filter(Boolean)

            if (points.length === 0) {
              return null
            }

            const isSelected = selectedTraceId === trace.traceId
            const isMatched = highlightedTraceIds.has(trace.traceId)
            const accent = getSelectionAccent(selectedTraceId)
            const stroke = isSelected ? accent : isMatched ? accent : trace.isPrimary ? '#292524' : '#a8a29e'
            const strokeOpacity = !activeSelection ? 0.32 : isSelected ? 0.94 : isMatched ? 0.82 : 0.08
            const strokeWidth = isSelected ? 3 : isMatched ? 2.1 : 1.25

            return (
              <g key={trace.traceId}>
                <polyline
                  points={points.join(' ')}
                  fill="none"
                  stroke="transparent"
                  strokeWidth={12}
                  tabIndex={0}
                  role="button"
                  aria-label={`Highlight path for ${trace.label}`}
                  onClick={() => onSelectTrace(trace.traceId)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault()
                      onSelectTrace(trace.traceId)
                    }
                  }}
                />
                <polyline
                  points={points.join(' ')}
                  fill="none"
                  stroke={stroke}
                  strokeOpacity={strokeOpacity}
                  strokeWidth={strokeWidth}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
              </g>
            )
          })}

          {matrix.columns.flatMap((column) =>
            column.cells.map((cell) => {
              if (!cell.isVisited) {
                return null
              }

              const position = layout.positions.get(cell.nodeKey)

              if (!position) {
                return null
              }

              const isSelected = selectedNodeKey === cell.nodeKey
              const isHighlighted = highlightedNodeKeys.has(cell.nodeKey)
              const fill = isSelected
                ? '#f59e0b'
                : isHighlighted
                  ? '#fde68a'
                  : cell.count > 1
                    ? '#fed7aa'
                    : '#fef3c7'
              const stroke = isSelected ? '#d97706' : isHighlighted ? '#f59e0b' : '#fdba74'
              const opacity = !activeSelection ? 1 : isSelected ? 1 : isHighlighted ? 1 : 0.34
              const graphNode: StepVocabularyNode = {
                nodeKey: cell.nodeKey,
                stepIndex: cell.stepIndex,
                word: cell.word,
                count: cell.count,
                traceIds: cell.traceIds,
              }

              return (
                <g
                  key={`matrix-cell-active-${cell.nodeKey}`}
                  role="button"
                  tabIndex={0}
                  aria-label={`${cell.word} at ${getStepLabel(cell.stepIndex)}, ${cell.count} matching traces`}
                  onClick={() => onSelectNode(graphNode)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault()
                      onSelectNode(graphNode)
                    }
                  }}
                  opacity={opacity}
                >
                  <rect
                    x={position.x}
                    y={position.y}
                    rx={4}
                    ry={4}
                    width={position.width}
                    height={position.height}
                    fill={fill}
                    stroke={stroke}
                  />
                  <title>{`${cell.word} at ${getStepLabel(cell.stepIndex)} (${cell.count} matching traces)`}</title>
                </g>
              )
            }),
          )}

          {matrix.vocabularyOrder.map((word, rowIndex) => {
            if (rowIndex % layout.labelInterval !== 0) {
              return null
            }

            const rowY = FULL_VECTOR_PADDING_TOP + rowIndex * (FULL_VECTOR_ROW_HEIGHT + FULL_VECTOR_ROW_GAP)

            return (
              <text
                key={`full-vector-label-${word}`}
                x={FULL_VECTOR_PADDING_LEFT + FULL_VECTOR_LABEL_WIDTH - 14}
                y={rowY + 12}
                textAnchor="end"
                className="fill-stone-500 text-[11px] font-medium"
              >
                {getWordPreview(word, labelPreviewLimit)}
              </text>
            )
          })}
        </svg>
      </div>
    </div>
  )
}

const SelectionPanel = ({
  activeTab,
  traces,
  highlightedTraceIds,
  selectedTrace,
  selectedStepNode,
  selectedGlobalWord,
  onSelectTrace,
  onClearSelection,
}: SelectionPanelProps) => {
  const matchedTraces = useMemo(() => {
    if (selectedTrace) {
      return [selectedTrace]
    }

    if (highlightedTraceIds.size === 0) {
      return []
    }

    return traces.filter((trace) => highlightedTraceIds.has(trace.traceId))
  }, [highlightedTraceIds, selectedTrace, traces])

  const isFullVectorCellSelection = activeTab === 'fullVector' && selectedStepNode !== null

  const summaryLabel = selectedTrace
    ? `Trace selected: ${selectedTrace.label}`
    : selectedStepNode
      ? isFullVectorCellSelection
        ? `Exact cell selected: ${selectedStepNode.word} at ${getStepLabel(selectedStepNode.stepIndex)}`
        : `Exact node selected: ${selectedStepNode.word} at ${getStepLabel(selectedStepNode.stepIndex)}`
      : selectedGlobalWord
        ? `Global word selected: ${selectedGlobalWord.word}`
        : 'No active selection'

  return (
    <aside
      aria-label="Vocabulary path selection details"
      className="rounded-lg border border-stone-200 bg-stone-50/70"
    >
      <div className="border-b border-stone-200 px-4 py-3">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h4 className="text-sm font-semibold text-stone-950">Selection Details</h4>
            <p className="mt-1 text-xs text-stone-500">{summaryLabel}</p>
          </div>
          <button
            type="button"
            tabIndex={0}
            onClick={onClearSelection}
            className="rounded-md border border-stone-200 bg-white px-2 py-1 text-xs font-medium text-stone-600 transition hover:border-stone-300 hover:text-stone-800 focus:outline-none focus:ring-2 focus:ring-stone-300"
          >
            Clear
          </button>
        </div>
      </div>

      <div className="space-y-4 px-4 py-4 text-sm text-stone-700">
        <div className="rounded-lg border border-stone-200 bg-white px-3 py-3">
          <p className="text-[11px] font-medium uppercase tracking-wide text-stone-400">Active view</p>
          <p className="mt-1 text-sm font-medium text-stone-900">
            {tabs.find((tab) => tab.id === activeTab)?.label}
          </p>
        </div>

        {selectedTrace ? (
          <div className="rounded-lg border border-stone-200 bg-white px-3 py-3">
            <p className="text-[11px] font-medium uppercase tracking-wide text-stone-400">Trace</p>
            <p className="mt-1 text-sm font-semibold text-stone-900">{selectedTrace.label}</p>
            <p className="mt-2 text-xs text-stone-500">{selectedTrace.words.length} words</p>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {selectedTrace.words.map((word, stepIndex) => (
                <span
                  key={`${selectedTrace.traceId}-${stepIndex}-${word}`}
                  className="rounded-full border border-stone-200 bg-stone-50 px-2 py-1 font-mono text-[11px] text-stone-700"
                >
                  {stepIndex + 1}. {word}
                </span>
              ))}
            </div>
            <p className="mt-3 whitespace-pre-wrap break-words font-mono text-xs leading-5 text-stone-600">
              {selectedTrace.originalText}
            </p>
          </div>
        ) : null}

        {selectedStepNode ? (
          <div className="rounded-lg border border-stone-200 bg-white px-3 py-3">
            <p className="text-[11px] font-medium uppercase tracking-wide text-stone-400">
              {isFullVectorCellSelection ? 'Exact cell' : 'Exact node'}
            </p>
            <p className="mt-1 text-sm font-semibold text-stone-900">
              {selectedStepNode.word} at {getStepLabel(selectedStepNode.stepIndex)}
            </p>
            <p className="mt-2 text-xs text-stone-500">
              {isFullVectorCellSelection
                ? `${selectedStepNode.count} matching ${
                    selectedStepNode.count === 1 ? 'trace visits' : 'traces visit'
                  } this row/column cell`
                : `${selectedStepNode.count} matching ${selectedStepNode.count === 1 ? 'trace' : 'traces'}`}
            </p>
          </div>
        ) : null}

        {selectedGlobalWord ? (
          <div className="rounded-lg border border-stone-200 bg-white px-3 py-3">
            <p className="text-[11px] font-medium uppercase tracking-wide text-stone-400">Global word</p>
            <p className="mt-1 text-sm font-semibold text-stone-900">{selectedGlobalWord.word}</p>
            <p className="mt-2 text-xs text-stone-500">
              {selectedGlobalWord.count} visits across steps {formatStepIndexes(selectedGlobalWord.stepIndexes)}
            </p>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {selectedGlobalWord.occurrences.map((occurrence) => (
                <span
                  key={`${selectedGlobalWord.word}-${occurrence.stepIndex}`}
                  className="rounded-full border border-stone-200 bg-stone-50 px-2 py-1 font-mono text-[11px] text-stone-700"
                >
                  {getStepLabel(occurrence.stepIndex)} x{occurrence.count}
                </span>
              ))}
            </div>
          </div>
        ) : null}

        <div className="rounded-lg border border-stone-200 bg-white px-3 py-3">
          <div className="flex items-center justify-between gap-3">
            <p className="text-[11px] font-medium uppercase tracking-wide text-stone-400">Matching traces</p>
            <span className="text-xs text-stone-400">{matchedTraces.length}</span>
          </div>

          {matchedTraces.length === 0 ? (
            <p className="mt-2 text-xs text-stone-500">
              Click a node, cell, or path to inspect which traces and words it touches.
            </p>
          ) : (
            <div className="mt-3 space-y-2">
              {matchedTraces.map((trace) => (
                <button
                  key={trace.traceId}
                  type="button"
                  tabIndex={0}
                  aria-label={`Inspect ${trace.label}`}
                  onClick={() => onSelectTrace(trace.traceId)}
                  className={`w-full rounded-lg border px-3 py-2 text-left transition focus:outline-none focus:ring-2 focus:ring-stone-300 ${
                    selectedTrace?.traceId === trace.traceId
                      ? 'border-blue-200 bg-blue-50'
                      : 'border-stone-200 bg-stone-50 hover:border-stone-300'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-stone-900">{trace.label}</p>
                      <p className="mt-1 truncate font-mono text-[11px] text-stone-500">{trace.normalizedText}</p>
                    </div>
                    <span className="shrink-0 text-[11px] text-stone-400">{trace.words.length}w</span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </aside>
  )
}

export default VocabularyPathComparison
