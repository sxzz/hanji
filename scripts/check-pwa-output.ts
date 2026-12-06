import assert from 'node:assert/strict'
import { readdir, readFile, stat } from 'node:fs/promises'
import { relative, resolve, sep } from 'node:path'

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

const manifest = JSON.parse(
  await readFile(resolve(OUTPUT, 'manifest.webmanifest'), 'utf8'),
) as Record<string, unknown>
const sw = await readFile(resolve(OUTPUT, 'sw.js'), 'utf8')
const shell = await readFile(resolve(OUTPUT, '200.html'), 'utf8')
const headers = await readFile(resolve(OUTPUT, '_headers'), 'utf8')

assert.equal(manifest.name, '汉智')
assert.equal(manifest.short_name, '汉智')
assert.deepEqual(manifest.name_localized, {
  'zh-CN': '汉智',
  'zh-TW': '漢智',
  'zh-HK': '漢智',
  'ja-JP': '漢智',
  'ko-KR': '漢智',
  'en-US': 'Hanji',
})
assert.deepEqual(manifest.short_name_localized, manifest.name_localized)
assert.deepEqual(manifest.description_localized, {
  'zh-CN':
    '汉智（Hanji）把同一个汉字并排与叠印，对照中国大陆、香港、台湾、日本和韩国的字形差异，并提供Unicode码点、笔画、字频、读音、字表收录与笔顺信息。',
  'zh-TW':
    '漢智（Hanji）把同一個漢字並排與疊印，對照中國大陸、香港、臺灣、日本和韓國的字形差異，並提供Unicode碼位、筆畫、字頻、讀音、字表收錄與筆順資訊。',
  'zh-HK':
    '漢智（Hanji）把同一個漢字並排與疊印，對照中國大陸、香港、台灣、日本和韓國的字形差異，並提供Unicode碼位、筆畫、字頻、讀音、字表收錄與筆順資訊。',
  'ja-JP':
    'Hanji（漢智）は、一つの漢字を並べて重ね、中国大陸・香港・台湾・日本・韓国の字形差を比較できるツールです。Unicodeコードポイント、画数、字頻、読み、字表への収録状況、筆順も確認できます。',
  'ko-KR':
    'Hanji(漢智)는 한 글자를 나란히 놓고 겹쳐 중국 대륙·홍콩·대만·일본·한국의 자형 차이를 비교하는 도구입니다. Unicode 코드 포인트, 획수, 글자 빈도, 독음, 자표 수록 여부와 필순도 확인할 수 있습니다.',
  'en-US':
    'Hanji compares the printed glyph forms of the same Han character across Mainland China, Hong Kong, Taiwan, Japan, and South Korea, with Unicode code points, stroke counts, frequency ranks, readings, character-list status, and stroke order.',
})
assert.equal(manifest.id, '/')
assert.equal(manifest.start_url, '/')
assert.equal(manifest.scope, '/')
assert.equal(manifest.display, 'standalone')
assert.equal(manifest.background_color, '#fbfaf7')
assert.equal(manifest.theme_color, '#fbfaf7')
assert.deepEqual(manifest.icons, [
  {
    src: '/pwa/icon-192.png',
    sizes: '192x192',
    type: 'image/png',
    purpose: 'any',
  },
  {
    src: '/pwa/icon-512.png',
    sizes: '512x512',
    type: 'image/png',
    purpose: 'any',
  },
  {
    src: '/pwa/maskable-icon-512.png',
    sizes: '512x512',
    type: 'image/png',
    purpose: 'maskable',
  },
])
assert.deepEqual(manifest.screenshots, [
  {
    src: '/pwa/screenshot-wide.png',
    sizes: '1280x720',
    type: 'image/png',
    form_factor: 'wide',
    label: '汉智桌面端字形对照界面',
  },
  {
    src: '/pwa/screenshot-narrow.png',
    sizes: '390x844',
    type: 'image/png',
    form_factor: 'narrow',
    label: '汉智移动端字形对照界面',
  },
])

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
assert.equal(strokeShardCount, 32)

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

assert.match(shell, /rel="manifest" href="\/manifest\.webmanifest"/)
assert.match(
  shell,
  /rel="apple-touch-icon" sizes="180x180" href="\/pwa\/apple-touch-icon-180\.png"/,
)
assert.match(shell, /rel="icon" type="image\/svg\+xml" href="\/favicon\.svg"/)
assert.match(
  shell,
  /name="theme-color" media="\(prefers-color-scheme: dark\)" content="#121215"/,
)
assert.match(shell, /name="application-name" content="汉智"/)
assert.match(shell, /name="apple-mobile-web-app-title" content="汉智"/)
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
