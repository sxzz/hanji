import { REGIONS, type CharRow, type FrequencyRegion } from './types.ts'

/** The selected regional form's frequency rank, or null when unranked. */
export function frequencyRankOf(
  row: CharRow,
  region: FrequencyRegion,
): number | null {
  return row.freq?.[REGIONS.indexOf(region)] ?? null
}
