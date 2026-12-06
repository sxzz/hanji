import { runInNewContext } from 'node:vm'
import { describe, expect, it } from 'vitest'
import { HEAD_SCRIPT } from '../app/utils/head-script.ts'
import {
  FLAGS_KEY,
  HIDDEN_KEY,
  LOCALE_KEY,
  OUTLINE_KEY,
  RESTORING_ATTRIBUTE,
} from '../app/utils/preference-restore.ts'
import { COLOR_KEY, STYLE_KEY } from '../app/utils/theme.ts'
import { THEME_COLOR_DARK } from '#shared/brand.ts'

interface RunOptions {
  storage?: Record<string, string>
  languages?: string[]
  prefersDark?: boolean
}

function runRestore({
  storage = {},
  languages = ['zh-CN'],
  prefersDark = false,
}: RunOptions = {}) {
  const attributes = new Set<string>()
  const classes = new Set<string>()
  const timers: (() => void)[] = []
  const themeColor = { content: '' }
  const documentElement = {
    lang: 'zh-CN',
    dataset: { style: 'sans' },
    classList: { add: (name: string) => classes.add(name) },
    hasAttribute: (name: string) => attributes.has(name),
    setAttribute: (name: string) => attributes.add(name),
    removeAttribute: (name: string) => attributes.delete(name),
  }

  runInNewContext(HEAD_SCRIPT, {
    document: { documentElement, querySelectorAll: () => [themeColor] },
    localStorage: {
      getItem: (key: string) => storage[key] ?? null,
    },
    matchMedia: () => ({ matches: prefersDark }),
    navigator: { languages, language: languages[0] ?? '' },
    setTimeout: (callback: () => void) => timers.push(callback),
  })

  return {
    dark: () => classes.has('dark'),
    style: () => documentElement.dataset.style,
    themeColor: () => themeColor.content,
    htmlLang: () => documentElement.lang,
    isRestoring: () => attributes.has(RESTORING_ATTRIBUTE),
    runFallback: () => timers.forEach((callback) => callback()),
  }
}

describe('theme restoration', () => {
  it('applies a stored style and colour scheme', () => {
    const page = runRestore({
      storage: { [STYLE_KEY]: '"serif"', [COLOR_KEY]: 'dark' },
    })
    expect(page.style()).toBe('serif')
    expect(page.dark()).toBe(true)
    expect(page.themeColor()).toBe(THEME_COLOR_DARK)
  })

  it('follows the system scheme unless light is stored', () => {
    expect(runRestore({ prefersDark: true }).dark()).toBe(true)
    expect(
      runRestore({
        prefersDark: true,
        storage: { [COLOR_KEY]: 'light' },
      }).dark(),
    ).toBe(false)
  })
})

describe('preference restoration screen', () => {
  it('leaves the static page visible when every preference is default', () => {
    expect(runRestore().isRestoring()).toBe(false)
    expect(
      runRestore({
        languages: ['ja-JP'],
        storage: { [LOCALE_KEY]: 'zh-CN' },
      }).isRestoring(),
    ).toBe(false)
  })

  it('normalizes stored column state before deciding it differs', () => {
    expect(
      runRestore({
        storage: { [HIDDEN_KEY]: JSON.stringify(['unknown', 'kr']) },
      }).isRestoring(),
    ).toBe(false)
    expect(
      runRestore({
        storage: {
          [HIDDEN_KEY]: JSON.stringify(['cn', 'hk', 'tw', 'jp', 'kr']),
        },
      }).isRestoring(),
    ).toBe(false)
  })

  it.each([
    ['stored English locale', { [LOCALE_KEY]: '"en-US"' }],
    ['flag labels', { [FLAGS_KEY]: 'true' }],
    ['outlines', { [OUTLINE_KEY]: '"true"' }],
    ['comparison scope', { [HIDDEN_KEY]: '[]' }],
  ])('hides a mismatching SSG frame for %s', (_, storage) => {
    expect(runRestore({ storage }).isRestoring()).toBe(true)
  })

  it('covers a browser-selected locale when no choice is stored', () => {
    const page = runRestore({ languages: ['en-GB', 'zh-TW'] })
    expect(page.isRestoring()).toBe(true)
    expect(page.htmlLang()).toBe('en-US')
  })

  it('restores a saved English choice ahead of browser preferences', () => {
    const page = runRestore({
      languages: ['ja-JP'],
      storage: { [LOCALE_KEY]: '"en-US"' },
    })
    expect(page.isRestoring()).toBe(true)
    expect(page.htmlLang()).toBe('en-US')
  })

  it('reveals the default page if the application never finishes', () => {
    const page = runRestore({ storage: { [LOCALE_KEY]: 'en-US' } })
    expect(page.isRestoring()).toBe(true)
    expect(page.htmlLang()).toBe('en-US')
    page.runFallback()
    expect(page.isRestoring()).toBe(false)
    expect(page.htmlLang()).toBe('zh-CN')
  })
})
