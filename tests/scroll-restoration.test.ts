import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  leaveScrollToBrowser,
  swipesBack,
  takeRestoredPosition,
} from '../app/utils/scroll-restoration.ts'
import type { Router } from 'vue-router'

const IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1'
const IPHONE_CHROME =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/138.0.7204.156 Mobile/15E148 Safari/604.1'
const IPAD =
  'Mozilla/5.0 (iPad; CPU OS 17_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.7 Mobile/15E148 Safari/604.1'
const MAC =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Safari/605.1.15'
const ANDROID =
  'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Mobile Safari/537.36'
const WINDOWS =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36'

describe('swipesBack', () => {
  it.each([
    ['iPhone Safari', IPHONE, 5],
    ['iPhone Chrome', IPHONE_CHROME, 5],
    ['iPad', IPAD, 5],
    ['iPad asking for the desktop site', MAC, 5],
  ])('is true for %s', (_name, agent, touchPoints) => {
    expect(swipesBack(agent, touchPoints)).toBe(true)
  })

  it.each([
    ['Mac Safari', MAC, 0],
    ['Android Chrome', ANDROID, 5],
    ['Windows touch laptop', WINDOWS, 10],
  ])('is false for %s', (_name, agent, touchPoints) => {
    expect(swipesBack(agent, touchPoints)).toBe(false)
  })
})

describe('leaveScrollToBrowser', () => {
  afterEach(() => vi.unstubAllGlobals())

  function setup() {
    // Like browsers, the mode belongs to each entry and a push inherits it
    const modes = new Map<number, ScrollRestoration>([[1, 'manual']])
    const history = {
      state: { position: 1 },
      get scrollRestoration() {
        return modes.get(this.state.position) ?? 'auto'
      },
      set scrollRestoration(mode: ScrollRestoration) {
        modes.set(this.state.position, mode)
      },
    }
    const listeners: Record<string, ((event: unknown) => void)[]> = {}
    const view = { scrollX: 0, scrollY: 0 }
    vi.stubGlobal('history', history)
    vi.stubGlobal('window', view)
    vi.stubGlobal('addEventListener', (type: string, fn: () => void) => {
      ;(listeners[type] ??= []).push(fn)
    })

    let pop: () => void = () => {}
    const before: (() => void)[] = []
    const resolve: (() => void)[] = []
    const after: (() => void)[] = []
    const router = {
      options: { history: { listen: (fn: () => void) => (pop = fn) } },
      beforeEach: (fn: () => void) => before.push(fn),
      beforeResolve: (fn: () => void) => resolve.push(fn),
      afterEach: (fn: () => void) => after.push(fn),
    } as unknown as Router
    leaveScrollToBrowser(router)

    const guard = () => {
      for (const fn of [...before, ...resolve]) fn()
    }
    const finish = (position: number) => {
      if (!modes.has(position)) modes.set(position, history.scrollRestoration)
      history.state = { position }
      for (const fn of after) fn()
    }
    return {
      modes,
      history,
      view,
      before,
      fire: (type: string, event: unknown = {}) =>
        listeners[type]?.forEach((fn) => fn(event)),
      push(position: number) {
        guard()
        finish(position)
      },
      // A step back or forward the router has not finished yet
      leave(position: number) {
        history.state = { position }
        this.fire('popstate')
        pop()
      },
      back(position: number) {
        this.leave(position)
        guard()
        finish(position)
      },
    }
  }

  it('keeps every entry on auto restoration', () => {
    const page = setup()
    expect(page.history.scrollRestoration).toBe('auto')

    // An entry from before keeps its own mode when gone back to
    page.modes.set(2, 'manual')
    page.leave(2)
    expect(page.modes.get(2)).toBe('auto')
  })

  it('keeps the entry left on auto when a later guard switches it', () => {
    const page = setup()
    // Nuxt's router plugin sets manual in a beforeEach of its own
    page.before.push(() => (page.history.scrollRestoration = 'manual'))
    page.push(2)
    expect(page.modes.get(1)).toBe('auto')
    expect(page.modes.get(2)).toBe('auto')
  })

  it('hands the router the position of the entry gone back to', () => {
    const page = setup()
    page.view.scrollY = 1200
    page.push(2)
    expect(takeRestoredPosition()).toBeUndefined()

    page.view.scrollY = 300
    page.back(1)
    expect(takeRestoredPosition()).toEqual({ left: 0, top: 1200 })
    // Consumed once
    expect(takeRestoredPosition()).toBeUndefined()

    // Forward again finds the detail page where it was left
    page.view.scrollY = 1200
    page.back(2)
    expect(takeRestoredPosition()).toEqual({ left: 0, top: 300 })
  })

  it('forgets a step cut short by the back/forward cache', () => {
    const page = setup()
    page.push(2)
    page.leave(1)
    page.fire('pageshow', { persisted: true })

    // The next push saves the page shown again, not the one left
    page.view.scrollY = 50
    page.push(2)
    expect(takeRestoredPosition()).toBeUndefined()
    page.back(1)
    expect(takeRestoredPosition()).toEqual({ left: 0, top: 50 })
  })
})
