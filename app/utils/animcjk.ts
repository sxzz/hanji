import type { PackedAnimCJK, StrokeDataRef } from '#shared/strokes.ts'
import type { Column } from '#shared/types.ts'

export interface StrokeOrderChoice {
  /** Stable selector value: the first visible column sharing this geometry. */
  column: Column
  columns: readonly Column[]
  char: string
  groupKey: string
  variant: number
}

export interface StrokeOrderCandidate {
  char: string
  column: Column
  data: StrokeDataRef
}

export const ANIMCJK_HOME = 'https://github.com/parsimonhi/animCJK'
export const ANIMCJK_LICENSE = '/notices/animcjk-APL.txt'

/** Collapse visible regions that point at the same deduplicated geometry. */
export function mergeStrokeOrderChoices(
  groupKey: string,
  candidates: readonly StrokeOrderCandidate[],
): StrokeOrderChoice[] {
  const choices = new Map<
    number,
    {
      column: Column
      columns: Column[]
      characters: Set<string>
      groupKey: string
      variant: number
    }
  >()

  for (const candidate of candidates) {
    const existing = choices.get(candidate.data.variant)
    if (existing) {
      existing.columns.push(candidate.column)
      existing.characters.add(candidate.char)
      continue
    }

    choices.set(candidate.data.variant, {
      column: candidate.column,
      columns: [candidate.column],
      characters: new Set([candidate.char]),
      groupKey,
      variant: candidate.data.variant,
    })
  }

  return [...choices.values()].map(({ characters, ...choice }) => ({
    ...choice,
    char: [...characters].join('／'),
  }))
}

export interface StrokeAnimationPath {
  /** Median the brush follows; it is clipped to `outline`. */
  d: string
  outline: string
  order: number
  start: readonly [number, number]
}

export function unpackAnimCJK(packed: PackedAnimCJK): StrokeAnimationPath[] {
  return packed.medians.map((points, index) => ({
    d: `M${points.join(' ')}`,
    outline: packed.outlines[index]!,
    order: index + 1,
    start: [points[0]!, points[1]!],
  }))
}
