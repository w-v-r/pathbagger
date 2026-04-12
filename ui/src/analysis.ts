export type BagResult = {
  index: number
  is_primary: boolean
  ok: boolean
  duration_ms: number
  value: string | null
  error: string | null
  exception_type: string | null
}

export type ResponseGroup = {
  normalizedText: string
  count: number
  traceLabels: string[]
  originalTexts: string[]
}

export type DurationStats = {
  min: number
  max: number
  median: number
  mean: number
  stdDev: number
}

export type LengthStat = {
  label: string
  wordCount: number
  charCount: number
}

const TRAILING_PUNCTUATION_PATTERN = /[!"#$%&'()*+,\-./:;<=>?@[\\\]^_`{|}~]+$/g

const getTraceLabel = (result: BagResult) => {
  if (result.is_primary) {
    return 'Primary'
  }

  return `Shadow ${result.index}`
}

const getWordCount = (text: string) => {
  const trimmedText = text.trim()

  if (!trimmedText) {
    return 0
  }

  return trimmedText.split(/\s+/).length
}

const getMedian = (values: number[]) => {
  if (values.length === 0) {
    return 0
  }

  const middleIndex = Math.floor(values.length / 2)

  if (values.length % 2 === 0) {
    return (values[middleIndex - 1] + values[middleIndex]) / 2
  }

  return values[middleIndex]
}

export const normalizeText = (text: string) =>
  text.toLowerCase().replace(/\s+/g, ' ').trim().replace(TRAILING_PUNCTUATION_PATTERN, '').trim()

export const groupResponses = (results: BagResult[]): ResponseGroup[] => {
  const groupsByNormalizedText = new Map<string, ResponseGroup>()

  results.forEach((result) => {
    const originalText = result.value ?? ''
    const normalizedText = normalizeText(originalText)
    const existingGroup = groupsByNormalizedText.get(normalizedText)

    if (existingGroup) {
      existingGroup.count += 1
      existingGroup.traceLabels.push(getTraceLabel(result))
      existingGroup.originalTexts.push(originalText)
      return
    }

    groupsByNormalizedText.set(normalizedText, {
      normalizedText,
      count: 1,
      traceLabels: [getTraceLabel(result)],
      originalTexts: [originalText],
    })
  })

  return [...groupsByNormalizedText.values()].sort((leftGroup, rightGroup) => {
    if (rightGroup.count !== leftGroup.count) {
      return rightGroup.count - leftGroup.count
    }

    return leftGroup.normalizedText.localeCompare(rightGroup.normalizedText)
  })
}

export const computeDurationStats = (results: BagResult[]): DurationStats => {
  const sortedDurations = results
    .map((result) => result.duration_ms)
    .filter((duration) => Number.isFinite(duration))
    .sort((leftDuration, rightDuration) => leftDuration - rightDuration)

  if (sortedDurations.length === 0) {
    return {
      min: 0,
      max: 0,
      median: 0,
      mean: 0,
      stdDev: 0,
    }
  }

  const totalDuration = sortedDurations.reduce((sum, duration) => sum + duration, 0)
  const mean = totalDuration / sortedDurations.length
  const variance =
    sortedDurations.reduce((sum, duration) => sum + (duration - mean) ** 2, 0) / sortedDurations.length

  return {
    min: sortedDurations[0],
    max: sortedDurations[sortedDurations.length - 1],
    median: getMedian(sortedDurations),
    mean,
    stdDev: Math.sqrt(variance),
  }
}

export const computeLengthStats = (results: BagResult[]): LengthStat[] =>
  results.map((result) => {
    const text = result.value ?? ''

    return {
      label: getTraceLabel(result),
      wordCount: getWordCount(text),
      charCount: text.length,
    }
  })

export type HistogramBin = {
  rangeStart: number
  rangeEnd: number
  count: number
  primaryCount: number
  shadowCount: number
}

const MIN_BINS = 3
const NICE_MULTIPLIERS = [1, 2, 2.5, 5, 10]

const getTargetBinCount = (dataLength: number) => {
  if (dataLength <= 5) return MIN_BINS
  if (dataLength <= 15) return 5

  return Math.min(10, Math.ceil(Math.sqrt(dataLength)))
}

const getNiceStep = (rawStep: number) => {
  if (rawStep <= 0) return 1

  const magnitude = Math.pow(10, Math.floor(Math.log10(rawStep)))

  for (const multiplier of NICE_MULTIPLIERS) {
    const candidate = multiplier * magnitude
    if (candidate >= rawStep) return candidate
  }

  return 10 * magnitude
}

const floorToStep = (value: number, step: number) =>
  Math.floor(value / step) * step

const ceilToStep = (value: number, step: number) =>
  Math.ceil(value / step) * step

export const computeHistogramBins = (
  values: { value: number; isPrimary: boolean }[],
): HistogramBin[] => {
  if (values.length === 0) return []

  const nums = values.map((v) => v.value)
  const dataMin = Math.min(...nums)
  const dataMax = Math.max(...nums)

  if (dataMin === dataMax) {
    const step = getNiceStep(dataMin / MIN_BINS) || 1
    const center = floorToStep(dataMin, step)

    return Array.from({ length: MIN_BINS }, (_, i) => {
      const rangeStart = center + (i - 1) * step
      const rangeEnd = rangeStart + step
      const isCenter = i === 1

      return {
        rangeStart,
        rangeEnd,
        count: isCenter ? values.length : 0,
        primaryCount: isCenter ? values.filter((v) => v.isPrimary).length : 0,
        shadowCount: isCenter ? values.filter((v) => !v.isPrimary).length : 0,
      }
    })
  }

  const targetBins = getTargetBinCount(values.length)
  const rawStep = (dataMax - dataMin) / targetBins
  const step = getNiceStep(rawStep)

  const niceMin = floorToStep(dataMin, step)
  const niceMax = ceilToStep(dataMax, step)
  const numBins = Math.max(MIN_BINS, Math.round((niceMax - niceMin) / step))
  const actualStep = (niceMax - niceMin) / numBins

  const bins: HistogramBin[] = Array.from({ length: numBins }, (_, i) => ({
    rangeStart: niceMin + i * actualStep,
    rangeEnd: niceMin + (i + 1) * actualStep,
    count: 0,
    primaryCount: 0,
    shadowCount: 0,
  }))

  values.forEach(({ value, isPrimary }) => {
    let binIndex = Math.floor((value - niceMin) / actualStep)
    if (binIndex >= numBins) binIndex = numBins - 1
    if (binIndex < 0) binIndex = 0

    bins[binIndex].count += 1
    if (isPrimary) {
      bins[binIndex].primaryCount += 1
    } else {
      bins[binIndex].shadowCount += 1
    }
  })

  return bins
}
