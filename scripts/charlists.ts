import { REGIONS, type RegionalTuple } from '#shared/types.ts'
import { parseCharList, parsePrimaryCharList, rawText } from './sources.ts'

export type ListName =
  | 'cn-1'
  | 'cn-2'
  | 'cn-3'
  | 'hk-common'
  | 'tw-common'
  | 'tw-sub'
  | 'jp-grade'
  | 'jp-joyo'
  | 'kr-basic'

/**
 * Each region's lists and the listing level they assign. The first list that
 * covers a character sets its level, so jp-grade (a subset of jp-joyo) wins.
 */
export const REGION_TIERS: RegionalTuple<[ListName, number][]> = [
  [
    ['cn-1', 1],
    ['cn-2', 2],
    ['cn-3', 3],
  ],
  [['hk-common', 1]],
  [
    ['tw-common', 1],
    ['tw-sub', 2],
  ],
  [
    ['jp-grade', 2],
    ['jp-joyo', 1],
  ],
  [['kr-basic', 1]],
]

/** Lists that only set listing levels and never generate rows. */
const LEVEL_ONLY = new Set<ListName>(['tw-sub', 'jp-grade'])

export interface Listing {
  char: string
  tier: number
  /** False when the list only glosses the character as a bracketed variant. */
  primary: boolean
}

export async function loadCharLists() {
  const lists = REGION_TIERS.flat()
  const texts = await Promise.all(
    lists.map(([name]) => rawText(`charlist/${name}.txt`)),
  )
  const sets = (parse: (text: string) => string[]) =>
    Object.fromEntries(
      lists.map(([name], index) => [name, new Set(parse(texts[index]!))]),
    ) as Record<ListName, Set<string>>
  // Bracketed variants count toward a listing level, but only primary entries
  // say that two characters are two.
  const covers = sets(parseCharList)
  const entries = sets(parsePrimaryCharList)

  const union = (region: number, of: Record<ListName, Set<string>>) =>
    new Set(
      REGION_TIERS[region]!.filter(([name]) => !LEVEL_ONLY.has(name)).flatMap(
        ([name]) => [...of[name]],
      ),
    )

  function listingOf(region: number, char: string): Listing | undefined {
    const lists = REGION_TIERS[region]!
    const tier = lists.find(([name]) => covers[name].has(char))?.[1]
    if (tier === undefined) return undefined
    return {
      char,
      tier,
      primary: lists.some(([name]) => entries[name].has(char)),
    }
  }

  return {
    entries,
    listingOf,
    /** Per region, every character its row-generating lists cover. */
    rowCovers: REGIONS.map((_, region) => union(region, covers)),
    /** Per region, the entries its row-generating lists carry in their own right. */
    rowEntries: REGIONS.map((_, region) => union(region, entries)),
  }
}
