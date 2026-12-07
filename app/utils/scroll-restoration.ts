import type { Router } from 'vue-router'

export interface ScrollPosition {
  left: number
  top: number
}

const IOS = /iP(?:hone|ad|od)/
// An iPad asks for desktop sites as a Mac, one with a touch screen
const MAC = /Macintosh/

/**
 * Whether the browser swipes back on its own, showing a picture of the page
 * gone back to: Safari and the home screen app on an iPhone or iPad. With
 * manual scroll restoration WebKit shows that picture only when the page left
 * is scrolled exactly as the one gone back to was, so after any scrolling the
 * swipe shows the bare background until the gesture ends.
 */
export function swipesBack(userAgent: string, maxTouchPoints: number): boolean {
  return IOS.test(userAgent) || (MAC.test(userAgent) && maxTouchPoints > 1)
}

// vue-router saves positions only while restoration is manual, so where the
// browser restores, keep each entry's own by vue-router's state.position
const positions = new Map<number, ScrollPosition>()
let restored: ScrollPosition | undefined

/** Where to put back the entry a back or forward step arrived at, once. */
export function takeRestoredPosition(): ScrollPosition | undefined {
  const position = restored
  restored = undefined
  return position
}

const currentEntry = (): number | undefined => history.state?.position

/**
 * Leaves scroll restoration to the browser, as `swipesBack` needs, while the
 * router still gets the position of an entry stepped back or forward to.
 * Browsers keep the mode on each history entry, not on the page: a pushed
 * entry inherits it, and entries from before this ran keep theirs. So it is
 * put back on every entry shown, left or arrived at, not set once.
 */
export function leaveScrollToBrowser(router: Router): void {
  const hold = () => {
    if (history.scrollRestoration !== 'auto') history.scrollRestoration = 'auto'
  }
  let shown = currentEntry()
  let popped = false
  const save = () => {
    if (shown !== undefined)
      positions.set(shown, { left: window.scrollX, top: window.scrollY })
  }

  hold()
  addEventListener('popstate', hold)
  // Runs inside the router's popstate handler, before its guards. WebKit
  // restores the arriving entry's scroll only after popstate, so the page
  // is still where the reader left it.
  router.options.history.listen(() => {
    save()
    popped = true
  })
  router.beforeEach(() => {
    if (!popped) save()
  })
  // After every beforeEach: Nuxt's router plugin registers one that switches
  // to manual on its second navigation, which would mark the entry left
  router.beforeResolve(hold)
  router.afterEach(() => {
    hold()
    shown = currentEntry()
    restored = popped && shown !== undefined ? positions.get(shown) : undefined
    popped = false
  })
  // A step that left the document never finishes in it; the back/forward
  // cache may bring the page back as it was without the router running
  addEventListener('pageshow', (event: PageTransitionEvent) => {
    if (!event.persisted) return
    popped = false
    restored = undefined
    shown = currentEntry()
  })
}
