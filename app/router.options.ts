import { listPlace } from './utils/list-place.ts'
import { takeRestoredPosition } from './utils/scroll-restoration.ts'
import type { RouterConfig } from '@nuxt/schema'

const config: RouterConfig = {
  // Here rather than in a component: the router's own scroll would undo it
  scrollBehavior(to, from, savedPosition) {
    const place = listPlace.value

    // A place covers one trip from a row and back; anything else ends it, so a
    // later trip from the hero cannot return to a stale row
    if (!to.path.startsWith('/char/')) listPlace.value = null

    const saved = takeRestoredPosition() ?? savedPosition
    if (saved) return saved

    // Measured because --nav-h changes at the md breakpoint
    if (to.hash) {
      const headerHeight =
        document.querySelector<HTMLElement>('header')?.offsetHeight ?? 0
      return { el: to.hash, top: headerHeight + 16 }
    }

    if (
      place &&
      from.path.startsWith('/char/') &&
      to.fullPath === place.fullPath
    )
      return { top: place.scrollY }

    // Filtering and sorting keep the reader's place; page turns scroll
    // themselves
    if (to.path === from.path) return false

    return { top: 0 }
  },
}

export default config
