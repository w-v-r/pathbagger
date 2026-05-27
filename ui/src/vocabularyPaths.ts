import { type BagResult, normalizeText } from './analysis'

export type VocabularyTracePath = {
  traceId: string
  label: string
  index: number
  isPrimary: boolean
  originalText: string
  normalizedText: string
  words: string[]
}

export type StepVocabularyNode = {
  nodeKey: string
  stepIndex: number
  word: string
  count: number
  traceIds: string[]
}

export type StepVocabularyEdge = {
  edgeKey: string
  stepIndex: number
  fromNodeKey: string
  toNodeKey: string
  fromWord: string
  toWord: string
  count: number
  traceIds: string[]
}

export type StepVocabularyStep = {
  stepIndex: number
  nodes: StepVocabularyNode[]
}

export type StepVocabularyGraph = {
  steps: StepVocabularyStep[]
  nodes: StepVocabularyNode[]
  edges: StepVocabularyEdge[]
  maxStepCount: number
}

export type GlobalWordOccurrence = {
  stepIndex: number
  count: number
}

export type GlobalWordNode = {
  word: string
  count: number
  traceIds: string[]
  stepIndexes: number[]
  occurrences: GlobalWordOccurrence[]
  averageStepIndex: number
}

export type VocabularyOrderingStat = {
  word: string
  earliestStepIndex: number
  globalCount: number
  traceCount: number
}

export type FullVocabularyCell = {
  stepIndex: number
  word: string
  nodeKey: string
  traceIds: string[]
  count: number
  isVisited: boolean
}

export type FullVocabularyColumn = {
  stepIndex: number
  cells: FullVocabularyCell[]
}

export type FullVocabularyMatrix = {
  vocabularyOrder: string[]
  wordOrderingStats: VocabularyOrderingStat[]
  columns: FullVocabularyColumn[]
  maxStepCount: number
}

export type VocabularyPathData = {
  traces: VocabularyTracePath[]
  stepGraph: StepVocabularyGraph
  globalWords: GlobalWordNode[]
  fullVocabularyMatrix: FullVocabularyMatrix
  uniqueWordCount: number
}

const EDGE_PUNCTUATION_PATTERN = /^[!"#$%&'()*+,./:;<=>?@[\\\]^_`{|}~-]+|[!"#$%&'()*+,./:;<=>?@[\\\]^_`{|}~-]+$/g

export const getTraceLabel = (result: BagResult) => {
  if (result.is_primary) {
    return 'Primary'
  }

  return `Shadow ${result.index}`
}

export const getStepNodeKey = (stepIndex: number, word: string) => `${stepIndex}:${word}`

export const normalizeVocabularyWords = (text: string) =>
  normalizeText(text)
    .split(/\s+/)
    .map((word) => word.replace(EDGE_PUNCTUATION_PATTERN, '').trim())
    .filter(Boolean)

export const buildVocabularyPathData = (results: BagResult[]): VocabularyPathData => {
  const traces: VocabularyTracePath[] = []
  const nodesByKey = new Map<string, StepVocabularyNode>()
  const edgesByKey = new Map<string, StepVocabularyEdge>()
  const globalWordsByWord = new Map<
    string,
    {
      word: string
      count: number
      traceIds: Set<string>
      stepIndexes: Set<number>
      countsByStepIndex: Map<number, number>
      totalStepIndex: number
      earliestStepIndex: number
    }
  >()

  results.forEach((result) => {
    const originalText = result.value ?? ''
    const normalizedText = normalizeText(originalText)
    const words = normalizeVocabularyWords(originalText)

    if (words.length === 0) {
      return
    }

    const traceId = `${result.is_primary ? 'primary' : 'shadow'}-${result.index}`
    const trace: VocabularyTracePath = {
      traceId,
      label: getTraceLabel(result),
      index: result.index,
      isPrimary: result.is_primary,
      originalText,
      normalizedText,
      words,
    }

    traces.push(trace)

    words.forEach((word, stepIndex) => {
      const nodeKey = getStepNodeKey(stepIndex, word)
      const existingNode = nodesByKey.get(nodeKey)

      if (existingNode) {
        existingNode.count += 1
        existingNode.traceIds.push(traceId)
      } else {
        nodesByKey.set(nodeKey, {
          nodeKey,
          stepIndex,
          word,
          count: 1,
          traceIds: [traceId],
        })
      }

      const existingGlobalWord = globalWordsByWord.get(word)

      if (existingGlobalWord) {
        existingGlobalWord.count += 1
        existingGlobalWord.traceIds.add(traceId)
        existingGlobalWord.stepIndexes.add(stepIndex)
        existingGlobalWord.totalStepIndex += stepIndex
        existingGlobalWord.earliestStepIndex = Math.min(existingGlobalWord.earliestStepIndex, stepIndex)
        existingGlobalWord.countsByStepIndex.set(
          stepIndex,
          (existingGlobalWord.countsByStepIndex.get(stepIndex) ?? 0) + 1,
        )
      } else {
        globalWordsByWord.set(word, {
          word,
          count: 1,
          traceIds: new Set([traceId]),
          stepIndexes: new Set([stepIndex]),
          countsByStepIndex: new Map([[stepIndex, 1]]),
          totalStepIndex: stepIndex,
          earliestStepIndex: stepIndex,
        })
      }

      if (stepIndex === words.length - 1) {
        return
      }

      const nextWord = words[stepIndex + 1]
      const nextNodeKey = getStepNodeKey(stepIndex + 1, nextWord)
      const edgeKey = `${nodeKey}->${nextNodeKey}`
      const existingEdge = edgesByKey.get(edgeKey)

      if (existingEdge) {
        existingEdge.count += 1
        existingEdge.traceIds.push(traceId)
        return
      }

      edgesByKey.set(edgeKey, {
        edgeKey,
        stepIndex,
        fromNodeKey: nodeKey,
        toNodeKey: nextNodeKey,
        fromWord: word,
        toWord: nextWord,
        count: 1,
        traceIds: [traceId],
      })
    })
  })

  const stepMap = new Map<number, StepVocabularyNode[]>()

  nodesByKey.forEach((node) => {
    const existingNodes = stepMap.get(node.stepIndex)

    if (existingNodes) {
      existingNodes.push(node)
      return
    }

    stepMap.set(node.stepIndex, [node])
  })

  const steps = [...stepMap.entries()]
    .sort(([leftStepIndex], [rightStepIndex]) => leftStepIndex - rightStepIndex)
    .map(([stepIndex, nodes]) => ({
      stepIndex,
      nodes: [...nodes].sort((leftNode, rightNode) => {
        if (rightNode.count !== leftNode.count) {
          return rightNode.count - leftNode.count
        }

        return leftNode.word.localeCompare(rightNode.word)
      }),
    }))

  const globalWords = [...globalWordsByWord.values()]
    .map((globalWord) => ({
      word: globalWord.word,
      count: globalWord.count,
      traceIds: [...globalWord.traceIds].sort(),
      stepIndexes: [...globalWord.stepIndexes].sort((leftStep, rightStep) => leftStep - rightStep),
      occurrences: [...globalWord.countsByStepIndex.entries()]
        .sort(([leftStep], [rightStep]) => leftStep - rightStep)
        .map(([stepIndex, count]) => ({
          stepIndex,
          count,
        })),
      averageStepIndex: globalWord.totalStepIndex / globalWord.count,
    }))
    .sort((leftWord, rightWord) => {
      if (rightWord.count !== leftWord.count) {
        return rightWord.count - leftWord.count
      }

      return leftWord.word.localeCompare(rightWord.word)
    })

  const wordOrderingStats = [...globalWordsByWord.values()]
    .map((globalWord) => ({
      word: globalWord.word,
      earliestStepIndex: globalWord.earliestStepIndex,
      globalCount: globalWord.count,
      traceCount: globalWord.traceIds.size,
    }))
    .sort((leftWord, rightWord) => {
      if (leftWord.earliestStepIndex !== rightWord.earliestStepIndex) {
        return leftWord.earliestStepIndex - rightWord.earliestStepIndex
      }

      if (rightWord.globalCount !== leftWord.globalCount) {
        return rightWord.globalCount - leftWord.globalCount
      }

      return leftWord.word.localeCompare(rightWord.word)
    })

  const vocabularyOrder = wordOrderingStats.map((wordStat) => wordStat.word)

  traces.sort((leftTrace, rightTrace) => {
    if (leftTrace.isPrimary !== rightTrace.isPrimary) {
      return leftTrace.isPrimary ? -1 : 1
    }

    return leftTrace.index - rightTrace.index
  })

  const maxStepCount = Math.max(0, ...traces.map((trace) => trace.words.length))
  const fullVocabularyMatrix: FullVocabularyMatrix = {
    vocabularyOrder,
    wordOrderingStats,
    columns: Array.from({ length: maxStepCount }, (_, stepIndex) => ({
      stepIndex,
      cells: vocabularyOrder.map((word) => {
        const nodeKey = getStepNodeKey(stepIndex, word)
        const node = nodesByKey.get(nodeKey)

        return {
          stepIndex,
          word,
          nodeKey,
          traceIds: node ? [...node.traceIds].sort() : [],
          count: node?.count ?? 0,
          isVisited: Boolean(node),
        }
      }),
    })),
    maxStepCount,
  }

  return {
    traces,
    stepGraph: {
      steps,
      nodes: steps.flatMap((step) => step.nodes),
      edges: [...edgesByKey.values()].sort((leftEdge, rightEdge) => {
        if (leftEdge.stepIndex !== rightEdge.stepIndex) {
          return leftEdge.stepIndex - rightEdge.stepIndex
        }

        if (rightEdge.count !== leftEdge.count) {
          return rightEdge.count - leftEdge.count
        }

        return leftEdge.edgeKey.localeCompare(rightEdge.edgeKey)
      }),
      maxStepCount,
    },
    globalWords,
    fullVocabularyMatrix,
    uniqueWordCount: globalWords.length,
  }
}
