import {
  COLUMNS,
  REGIONS,
  type CharRow,
  type Column,
  type Region,
} from './types.ts'

/** AnimCJK has no Hong Kong set; HK borrows an available matching glyph. */
export const ANIMCJK_REGIONS = [
  'cn',
  'tw',
  'jp',
  'kr',
] as const satisfies readonly Region[]
export type AnimCJKRegion = (typeof ANIMCJK_REGIONS)[number]

// A few hash shards keep lookups light without one Cloudflare Pages file per
// character. All regional forms in a row share the row key, hence one shard.
export const STROKE_SHARD_COUNT = 32

export const strokeShardIndex = (groupKey: string): number =>
  groupKey.codePointAt(0)! % STROKE_SHARD_COUNT

export const strokeShardFile = (index: number): string =>
  `${index.toString(16).padStart(2, '0')}.json`

export const HK_STROKE_FALLBACK = [
  'tw',
  'cn',
  'jp',
  'kr',
] as const satisfies readonly AnimCJKRegion[]

const STROKE_VARIANT_BITS = 3
const STROKE_VARIANT_MASK = (1 << STROKE_VARIANT_BITS) - 1

export function strokeVariantIndex(
  strokeMap: number | undefined,
  column: Column,
): number | undefined {
  const shift = COLUMNS.indexOf(column) * STROKE_VARIANT_BITS
  const encoded = ((strokeMap ?? 0) >> shift) & STROKE_VARIANT_MASK
  return encoded === 0 ? undefined : encoded - 1
}

export function setStrokeVariant(
  strokeMap: number,
  column: Column,
  variant: number,
): number {
  if (!Number.isInteger(variant) || variant < 0 || variant >= COLUMNS.length)
    throw new Error(`invalid stroke variant: ${variant}`)
  const shift = COLUMNS.indexOf(column) * STROKE_VARIANT_BITS
  return (
    (strokeMap & ~(STROKE_VARIANT_MASK << shift)) | ((variant + 1) << shift)
  )
}

export interface StrokeDataRef {
  char: string
  region: AnimCJKRegion
  variant: number
}

/** Resolve the actual regional dataset behind a visible comparison column. */
export function strokeDataRef(
  row: CharRow,
  column: Column,
): StrokeDataRef | undefined {
  const variant = strokeVariantIndex(row.strokeMap, column)
  if (variant === undefined) return undefined

  if (column === 'old')
    return row.old ? { char: row.old.char, region: 'jp', variant } : undefined

  if (column !== 'hk') {
    const index = REGIONS.indexOf(column)
    return { char: row.chars[index]!, region: column, variant }
  }

  const hkIndex = REGIONS.indexOf('hk')
  const hkGlyph = row.glyph[hkIndex]
  for (const region of HK_STROKE_FALLBACK) {
    const index = REGIONS.indexOf(region)
    if (
      row.glyph[index] === hkGlyph &&
      strokeVariantIndex(row.strokeMap, region) === variant
    )
      return { char: row.chars[index]!, region, variant }
  }
  return undefined
}

export interface PackedAnimCJK {
  /** One x, y, x, y… sequence per stroke. */
  medians: number[][]
  outlines: string[]
}

export interface PackedStrokeShard {
  _meta: {
    modifiedAt: string
    version: number
    sources: {
      animcjk: {
        license: string
        licenseUrl: string
        modification: string
        source: string
      }
    }
  }
  groups: Record<string, PackedStrokeGroup>
}

export interface PackedStrokeGroup {
  /** Each distinct ordered outline sequence is stored once per row. */
  variants: PackedAnimCJK[]
}
