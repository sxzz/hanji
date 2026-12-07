import { existsSync, readFileSync } from 'node:fs'
import { writeFile } from 'node:fs/promises'
import process from 'node:process'
import {
  ASSET_URLS,
  fetchSource,
  parseSourceLock,
  sha256,
  SOURCE_LOCK_PATH,
  writeRaw,
  type LockedAsset,
  type SourceLock,
} from './sources.ts'

const GITHUB_RAW =
  /^https:\/\/raw\.githubusercontent\.com\/([^/]+\/[^/]+)\/([^/]+)\/(.+)$/
const GITHUB_ARCHIVE =
  /^https:\/\/github\.com\/([^/]+\/[^/]+)\/archive\/refs\/heads\/([^/]+)\.zip$/
const GITHUB_LATEST_RELEASE =
  /^https:\/\/github\.com\/([^/]+\/[^/]+)\/releases\/latest\/download\/([^/]+)$/
const UNICODE_LATEST = 'https://www.unicode.org/Public/UCD/latest/ucd/'

export interface Resolver {
  revision: (repo: string, ref: string) => Promise<string>
  latestRelease: (repo: string, asset: string) => Promise<string>
  unicodeVersion: () => Promise<string>
}

export async function pinUrl(url: string, resolver: Resolver): Promise<string> {
  const raw = GITHUB_RAW.exec(url)
  if (raw) {
    const [, repo, ref, path] = raw
    return `https://raw.githubusercontent.com/${repo}/${await resolver.revision(repo!, ref!)}/${path}`
  }
  const archive = GITHUB_ARCHIVE.exec(url)
  if (archive) {
    const [, repo, ref] = archive
    return `https://github.com/${repo}/archive/${await resolver.revision(repo!, ref!)}.zip`
  }
  const release = GITHUB_LATEST_RELEASE.exec(url)
  if (release) return resolver.latestRelease(release[1]!, release[2]!)
  if (url.startsWith(UNICODE_LATEST))
    return url.replace(
      UNICODE_LATEST,
      `https://www.unicode.org/Public/${await resolver.unicodeVersion()}/ucd/`,
    )
  return url
}

// Every UCD data file names its own version in a generated first line; the
// prose ReadMe has been reworded between releases.
export function parseUnicodeVersion(blocks: string): string {
  const match = /^# Blocks-(\d+\.\d+\.\d+)\.txt\s*$/m.exec(blocks)
  if (!match) throw new Error('cannot parse Unicode version from Blocks.txt')
  return match[1]!
}

/**
 * Same bytes keep their old entry, so the lock only changes when content
 * does, not whenever an upstream repository gets an unrelated commit.
 */
export function nextAsset(
  previous: LockedAsset | undefined,
  next: LockedAsset,
): LockedAsset {
  return previous?.sha256 === next.sha256 && previous.size === next.size
    ? previous
    : next
}

function networkResolver(): Resolver {
  const memo = new Map<string, Promise<string>>()
  const once = (key: string, resolve: () => Promise<string>) => {
    if (!memo.has(key)) memo.set(key, resolve())
    return memo.get(key)!
  }
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github.sha',
    'User-Agent': 'hanji-source-lock',
  }
  if (process.env.GITHUB_TOKEN)
    headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`

  return {
    revision: (repo, ref) =>
      once(`${repo}@${ref}`, async () => {
        const res = await fetch(
          `https://api.github.com/repos/${repo}/commits/${encodeURIComponent(ref)}`,
          { headers },
        )
        const sha = (await res.text()).trim()
        if (!res.ok || !/^[a-f\d]{40}$/.test(sha))
          throw new Error(`cannot resolve ${repo}@${ref}: ${res.status}`)
        return sha
      }),
    latestRelease: (repo, asset) =>
      once(`${repo}/${asset}`, async () => {
        // The first redirect names the release tag; following it would end at
        // an expiring storage URL.
        const res = await fetch(
          `https://github.com/${repo}/releases/latest/download/${asset}`,
          { method: 'HEAD', redirect: 'manual' },
        )
        const location = res.headers.get('location') ?? ''
        if (
          !location.startsWith(
            `https://github.com/${repo}/releases/download/`,
          ) ||
          !location.endsWith(`/${asset}`)
        )
          throw new Error(
            `cannot resolve latest ${repo}/${asset}: ${res.status} ${location}`,
          )
        return location
      }),
    unicodeVersion: () =>
      once('unicode', async () =>
        parseUnicodeVersion(
          (await fetchSource(`${UNICODE_LATEST}Blocks.txt`)).toString('utf8'),
        ),
      ),
  }
}

async function main(): Promise<void> {
  const before = existsSync(SOURCE_LOCK_PATH)
    ? readFileSync(SOURCE_LOCK_PATH, 'utf8')
    : undefined
  const previous: SourceLock = before ? parseSourceLock(before) : {}

  process.stderr.write('Resolving source versions...\n')
  const resolver = networkResolver()
  const queue = await Promise.all(
    Object.entries(ASSET_URLS).map(async ([name, url]) => {
      const pinned = await pinUrl(url, resolver)
      // A URL that pinning left alone can change in place, so recheck it.
      const recheck = pinned === url || previous[name]?.url !== pinned
      return { name, pinned, recheck }
    }),
  )

  process.stderr.write('Checking changed sources...\n')
  const assets = new Map<string, LockedAsset>()
  const worker = async () => {
    for (let item; (item = queue.shift());) {
      const { name, pinned, recheck } = item
      if (!recheck) {
        assets.set(name, previous[name]!)
        continue
      }
      process.stderr.write(`  ↓ ${name}\n`)
      const data = await fetchSource(pinned)
      await writeRaw(name, data)
      assets.set(
        name,
        nextAsset(previous[name], {
          url: pinned,
          sha256: sha256(data),
          size: data.byteLength,
        }),
      )
    }
  }
  await Promise.all(Array.from({ length: 4 }, worker))

  const lock: SourceLock = Object.fromEntries(
    Object.keys(ASSET_URLS).map((name) => [name, assets.get(name)!]),
  )
  const after = `${JSON.stringify(lock, null, 2)}\n`
  if (after === before) {
    process.stderr.write('Sources unchanged; skipping data build.\n')
    return
  }
  await writeFile(SOURCE_LOCK_PATH, after)
  process.stderr.write(
    'Lockfile updated. Building data from locked sources...\n',
  )
  await import('./build-data.ts')
  await import('./build-fonts.ts')
  await (await import('./build-audio.ts')).buildAudio()
}

if (import.meta.main) await main()
