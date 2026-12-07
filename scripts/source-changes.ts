import {
  cpSync,
  existsSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from 'node:fs'
import { join, relative } from 'node:path'
import process from 'node:process'
import { parseArgs } from 'node:util'
import {
  DATA_DIR,
  parseSourceLock,
  ROOT,
  SOURCE_LOCK_PATH,
  STROKE_DIR,
  type LockedAsset,
  type SourceLock,
} from './sources.ts'
import type { CharsData } from '../shared/types.ts'

const CHARS_PATH = join(DATA_DIR, 'chars.json')
const SNAPSHOT_PATHS = [SOURCE_LOCK_PATH, CHARS_PATH, STROKE_DIR]

interface Version {
  source: string
  version: string
  repo?: string
  ref?: string
}

function versionOf(asset: LockedAsset): Version {
  let match =
    /^https:\/\/raw\.githubusercontent\.com\/([^/]+\/[^/]+)\/([a-f\d]{40})\//.exec(
      asset.url,
    ) ??
    /^https:\/\/github\.com\/([^/]+\/[^/]+)\/archive\/([a-f\d]{40})\.zip$/.exec(
      asset.url,
    )
  if (match)
    return {
      source: match[1]!,
      version: match[2]!.slice(0, 7),
      repo: match[1],
      ref: match[2],
    }
  match =
    /^https:\/\/github\.com\/([^/]+\/[^/]+)\/releases\/download\/([^/]+)\//.exec(
      asset.url,
    )
  if (match)
    return {
      source: match[1]!,
      version: decodeURIComponent(match[2]!),
      repo: match[1],
      ref: match[2],
    }
  match = /^https:\/\/www\.unicode\.org\/Public\/([\d.]+)\//.exec(asset.url)
  if (match) return { source: 'Unicode', version: match[1]! }
  return { source: new URL(asset.url).hostname, version: '' }
}

const formatSize = (bytes: number): string =>
  bytes < 1024 * 1024
    ? `${(bytes / 1024).toFixed(1)} KiB`
    : `${(bytes / 1024 / 1024).toFixed(1)} MiB`

const code = (text: string): string =>
  `\`${text.replaceAll('|', String.raw`\|`)}\``

function sample(items: string[], limit: number): string {
  const shown = items.slice(0, limit).join(' ')
  return items.length > limit
    ? `${shown} … (+${items.length - limit} more)`
    : shown
}

export function diffLocks(before: SourceLock, after: SourceLock): string[] {
  const names = [...new Set([...Object.keys(after), ...Object.keys(before)])]
  const changed = names.filter(
    (name) => JSON.stringify(before[name]) !== JSON.stringify(after[name]),
  )
  if (!changed.length) return ['No locked asset changed.']

  const lines = [
    `${changed.length} of ${Object.keys(after).length} locked assets changed.`,
    '',
    '| Asset | Source | Before | After |',
    '| --- | --- | --- | --- |',
  ]
  for (const name of changed) {
    const old = before[name] && versionOf(before[name])
    const now = after[name] && versionOf(after[name])
    // Without a version in the URL, only the checksum tells them apart.
    const sameVersion = old?.version === now?.version
    const side = (asset?: LockedAsset, version?: Version) =>
      asset && version
        ? `${code(sameVersion || !version.version ? `sha256:${asset.sha256.slice(0, 8)}` : version.version)} · ${formatSize(asset.size)}`
        : '—'
    const source =
      old?.repo && old.repo === now?.repo
        ? `[${now.repo}](https://github.com/${now.repo}/compare/${old.ref}...${now.ref})`
        : (now ?? old)!.source
    lines.push(
      `| ${code(name)} | ${source} | ${side(before[name], old)} | ${side(after[name], now)} |`,
    )
  }
  return lines
}

const preview = (value: unknown): string => {
  const json = JSON.stringify(value) ?? '—'
  return code(json.length > 60 ? `${json.slice(0, 59)}…` : json)
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/** Changed fields, one level deep so `readings.on` is told apart from `readings.kun`. */
function* changes(
  before: object,
  after: object,
  prefix = '',
): Generator<[string, unknown, unknown]> {
  const was = before as Record<string, unknown>
  const is = after as Record<string, unknown>
  for (const key of new Set([...Object.keys(was), ...Object.keys(is)])) {
    if (JSON.stringify(was[key]) === JSON.stringify(is[key])) continue
    if (!prefix && isRecord(was[key]) && isRecord(is[key]))
      yield* changes(was[key], is[key], `${key}.`)
    else yield [`${prefix}${key}`, was[key], is[key]]
  }
}

export function diffDataset(before: CharsData, after: CharsData): string[] {
  const lines = ['| Stat | Before | After |', '| --- | ---: | ---: |']
  for (const [stat, value] of Object.entries(after.stats)) {
    if (typeof value !== 'number') continue
    const old = before.stats[stat as keyof CharsData['stats']]
    lines.push(`| ${stat} | ${old} | ${value} |`)
  }

  const oldRows = new Map(before.rows.map((row) => [row.key, row]))
  const newKeys = new Set(after.rows.map((row) => row.key))
  const added = after.rows.filter((row) => !oldRows.has(row.key))
  const removed = before.rows.filter((row) => !newKeys.has(row.key))
  const fields = new Map<string, { rows: number; examples: string[] }>()
  let changedRows = 0
  for (const row of after.rows) {
    const old = oldRows.get(row.key)
    if (!old) continue
    let changed = false
    for (const [field, was, is] of changes(old, row)) {
      changed = true
      const stats = fields.get(field) ?? { rows: 0, examples: [] }
      stats.rows++
      if (stats.examples.length < 3)
        stats.examples.push(`${row.key} ${preview(was)} → ${preview(is)}`)
      fields.set(field, stats)
    }
    if (changed) changedRows++
  }

  lines.push(
    '',
    `Rows added: ${
      added.length
        ? sample(
            added.map((row) => row.key),
            40,
          )
        : 'none'
    }`,
    '',
    `Rows removed: ${
      removed.length
        ? sample(
            removed.map((row) => row.key),
            40,
          )
        : 'none'
    }`,
    '',
    `Rows changed: ${changedRows}`,
  )
  if (fields.size) {
    lines.push('', '| Field | Rows | Examples |', '| --- | ---: | --- |')
    for (const [field, { rows, examples }] of fields)
      lines.push(`| ${code(field)} | ${rows} | ${examples.join('<br>')} |`)
  }
  return lines
}

export function diffStrokes(
  before: ReadonlyMap<string, string>,
  after: ReadonlyMap<string, string>,
): string[] {
  const added = [...after.keys()].filter((key) => !before.has(key))
  const removed = [...before.keys()].filter((key) => !after.has(key))
  const changed = [...after].filter(
    ([key, value]) => before.has(key) && before.get(key) !== value,
  )
  if (!added.length && !removed.length && !changed.length)
    return ['No stroke data changed.']
  return [
    `Characters: ${before.size} → ${after.size}`,
    '',
    `Added: ${sample(added, 40) || 'none'}`,
    '',
    `Removed: ${sample(removed, 40) || 'none'}`,
    '',
    `Changed: ${sample(
      changed.map(([key]) => key),
      40,
    )}`,
  ]
}

function readStrokes(dir: string): Map<string, string> {
  const out = new Map<string, string>()
  for (const file of readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .toSorted()) {
    const shard = JSON.parse(readFileSync(join(dir, file), 'utf8')) as {
      groups: Record<string, unknown>
    }
    for (const [key, group] of Object.entries(shard.groups))
      out.set(key, JSON.stringify(group))
  }
  return out
}

/** A PR body in the account-wide pull request template. */
export function report(
  snapshot: string,
  tests?: string,
  runUrl?: string,
): string {
  const snapshotOf = (path: string) => join(snapshot, relative(ROOT, path))
  const readJson = <T>(path: string): T =>
    JSON.parse(readFileSync(path, 'utf8'))
  const lines = [
    '### AI usage',
    '',
    '- [x] No AI was used in this PR.',
    '- [ ] AI was used:',
    '  - [ ] I have carefully reviewed the AI-generated content myself.',
    '',
    '### Description',
    '',
    'Scheduled `pnpm update:sources` found upstream content changes. Review the source and dataset diffs below before merging.',
    '',
    '#### Sources',
    '',
    ...diffLocks(
      parseSourceLock(readFileSync(snapshotOf(SOURCE_LOCK_PATH), 'utf8')),
      parseSourceLock(readFileSync(SOURCE_LOCK_PATH, 'utf8')),
    ),
  ]
  if (existsSync(snapshotOf(CHARS_PATH)) && existsSync(CHARS_PATH))
    lines.push(
      '',
      '#### Dataset',
      '',
      ...diffDataset(
        readJson<CharsData>(snapshotOf(CHARS_PATH)),
        readJson<CharsData>(CHARS_PATH),
      ),
    )
  if (existsSync(snapshotOf(STROKE_DIR)) && existsSync(STROKE_DIR))
    lines.push(
      '',
      '#### Stroke data',
      '',
      ...diffStrokes(
        readStrokes(snapshotOf(STROKE_DIR)),
        readStrokes(STROKE_DIR),
      ),
    )
  lines.push('', '### Linked Issues', '', '### Additional context', '')
  if (tests)
    lines.push(
      `- \`pnpm test\`: ${tests === 'success' ? 'passed' : `**${tests}**; fix the affected tests on this branch before merging`}`,
    )
  if (runUrl) lines.push(`- Generated by [this workflow run](${runUrl}).`)
  lines.push(
    '- Checks do not start on pull requests opened by GitHub Actions; close and reopen this PR to run them.',
  )
  return `${lines.join('\n')}\n`
}

if (import.meta.main) {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: {
      tests: { type: 'string' },
      'run-url': { type: 'string' },
      output: { type: 'string' },
    },
  })
  const [command, dir] = positionals
  if (command === 'snapshot' && dir) {
    for (const path of SNAPSHOT_PATHS)
      if (existsSync(path))
        cpSync(path, join(dir, relative(ROOT, path)), { recursive: true })
  } else if (command === 'report' && dir) {
    const body = report(dir, values.tests, values['run-url'])
    if (values.output) writeFileSync(values.output, body)
    else process.stdout.write(body)
  } else {
    throw new Error(
      'usage: source-changes.ts snapshot <dir> | report <dir> [--tests <outcome>] [--run-url <url>] [--output <file>]',
    )
  }
}
