import assert from 'node:assert/strict'
import { readdir, readFile, stat } from 'node:fs/promises'
import { relative, resolve, sep } from 'node:path'
import { STROKE_SHARD_COUNT } from '#shared/strokes.ts'

const ROOT = resolve(import.meta.dirname, '..')
const OUTPUT = resolve(ROOT, '.output/public')

async function listFiles(directory: string): Promise<string[]> {
  const entries = await readdir(directory, { withFileTypes: true })
  return (
    await Promise.all(
      entries.map((entry) => {
        const path = resolve(directory, entry.name)
        return entry.isDirectory() ? listFiles(path) : [path]
      }),
    )
  ).flat()
}

const webPath = (file: string): string =>
  `/${relative(OUTPUT, file).split(sep).join('/')}`

const sw = await readFile(resolve(OUTPUT, 'sw.js'), 'utf8')
const headers = await readFile(resolve(OUTPUT, '_headers'), 'utf8')

const precacheEntries = [
  ...sw.matchAll(/\{\s*url:\s*("(?:\\.|[^"\\])*")/g),
].map((match) => JSON.parse(match[1]!) as string)
const precache = new Set(
  precacheEntries.map((url) => new URL(url, 'https://hanji.invalid').pathname),
)

assert.equal(
  precache.size,
  precacheEntries.length,
  'The generated precache manifest contains duplicate URLs.',
)

const nuxtAssets = await listFiles(resolve(OUTPUT, '_nuxt'))
let strokeShardCount = 0
for (const asset of nuxtAssets) {
  const path = webPath(asset)
  const { size } = await stat(asset)
  assert.ok(size <= 4 * 1024 * 1024, `${path} is larger than the 4 MiB limit.`)
  if (/^\/_nuxt\/[\da-f]{2}\.[^/]+\.json$/.test(path)) strokeShardCount++
  assert.ok(precache.has(path), `${path} is missing from the precache.`)
}
assert.equal(strokeShardCount, STROKE_SHARD_COUNT)

const notices = (await listFiles(resolve(OUTPUT, 'notices'))).map(webPath)
const requiredStableAssets = [
  '/200.html',
  '/data/chars.json',
  '/manifest.webmanifest',
  '/favicon.svg',
  '/favicon-32x32.png',
  '/favicon.ico',
  '/logo.svg',
  '/logo-seal.svg',
  '/pwa/icon-192.png',
  '/pwa/icon-512.png',
  '/pwa/maskable-icon-512.png',
  '/pwa/apple-touch-icon-180.png',
  '/pwa/screenshot-wide.png',
  '/pwa/screenshot-narrow.png',
  ...notices,
]
for (const asset of requiredStableAssets)
  assert.ok(precache.has(asset), `${asset} is missing from the precache.`)

const forbidden = [...precache].filter(
  (url) =>
    url.startsWith('/char/') ||
    url.startsWith('/og/') ||
    url === '/sitemap.xml' ||
    url === '/robots.txt',
)
assert.deepEqual(forbidden, [], 'Excluded static output entered the precache.')

assert.match(sw, /^enable\(\);$/m, 'Navigation preload is not enabled.')
assert.match(sw, /^cleanupOutdatedCaches\(\);$/m)
assert.match(sw, /^self\.skipWaiting\(\);$/m)
assert.match(sw, /^clientsClaim\(\);$/m)
assert.match(sw, /new NetworkFirst\(/)
assert.match(sw, /"networkTimeoutSeconds": 3,/)
assert.match(
  sw,
  /new PrecacheFallbackPlugin\(\{ "fallbackURL": "\/200\.html" \}\)/,
)
assert.doesNotMatch(
  sw,
  /createHandlerBoundToURL\(\s*"\/"\s*\)/,
  'Nuxt added a root-shell route ahead of the Network First handler.',
)

assert.match(
  headers,
  /\/sw\.js\n {2}Cache-Control: public, max-age=0, must-revalidate/,
)
assert.match(
  headers,
  /\/manifest\.webmanifest\n {2}Content-Type: application\/manifest\+json; charset=utf-8\n {2}Cache-Control: public, max-age=0, must-revalidate/,
)

const precacheBytes = (
  await Promise.all(
    [...precache]
      .filter((url) => url !== '/data/chars.json')
      .map(async (url) => {
        const file = resolve(OUTPUT, `.${decodeURIComponent(url)}`)
        return (await stat(file)).size
      }),
  )
).reduce((total, size) => total + size, 0)
const charsBytes = (await stat(resolve(OUTPUT, 'data/chars.json'))).size

console.log(
  `Verified ${precache.size} PWA resources (${((precacheBytes + charsBytes) / 1024 / 1024).toFixed(2)} MiB).`,
)
