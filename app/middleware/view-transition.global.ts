import type { RouteMiddleware } from '#app'

const DETAIL_PATH = /^\/char\/[^/]+\/?$/

/** Only the list and a character detail morph into each other, both ways. */
const viewTransition: RouteMiddleware = (to, from) => {
  to.meta.viewTransition =
    (from.path === '/' && DETAIL_PATH.test(to.path)) ||
    (DETAIL_PATH.test(from.path) && to.path === '/')
}

export default viewTransition
