import {
  strokeShardFile,
  strokeShardIndex,
  type PackedStrokeGroup,
  type PackedStrokeShard,
} from '#shared/strokes.ts'

const strokeAssetLoaders = import.meta.glob('../assets/strokes/*.json', {
  import: 'default',
  query: '?url&no-inline',
}) as Record<string, () => Promise<string>>

const shardRequests = new Map<number, Promise<PackedStrokeShard>>()

async function fetchShard(index: number): Promise<PackedStrokeShard> {
  const file = strokeShardFile(index)
  const loadUrl = strokeAssetLoaders[`../assets/strokes/${file}`]
  if (!loadUrl)
    throw new Error(`missing stroke shard ${file}; run pnpm build:data first`)
  const response = await fetch(await loadUrl())
  if (!response.ok) throw new Error(`stroke shard returned ${response.status}`)
  return response.json()
}

export async function loadStrokeGroup(
  groupKey: string,
): Promise<PackedStrokeGroup | undefined> {
  const index = strokeShardIndex(groupKey)
  let request = shardRequests.get(index)
  if (!request) {
    request = fetchShard(index)
    // Forget failures so a retry fetches again.
    request.catch(() => shardRequests.delete(index))
    shardRequests.set(index, request)
  }
  return (await request).groups[groupKey]
}

// Timing was tuned as 9 ms per unit on a 109-unit board; AnimCJK uses 1024.
const MS_PER_UNIT = (9 * 109) / 1024

/** Long sweeps take visibly longer than dots, within a calm readable range. */
export const strokeDuration = (length: number): number =>
  Math.round(Math.max(360, Math.min(780, length * MS_PER_UNIT)))
