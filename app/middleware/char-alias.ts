import { useCharDetails } from '~/composables/char-detail.ts'
import { charPath } from '~/composables/char-navigation.ts'
import { defineNuxtRouteMiddleware, navigateTo } from '#app'

/**
 * A character that is not a row key of its own still has a URL: /char/著
 * redirects to /char/着, /char/国 to /char/國. Anything that names no row at
 * all falls through to the page, which raises the 404.
 */
export default defineNuxtRouteMiddleware(async (to) => {
  // Narrows the typed route so `params.key` is known to exist
  if (to.name !== 'char-key') return
  const key = String(to.params.key)
  if (import.meta.client && Object.hasOwn(useCharDetails().value, key)) return

  const { aliasTarget, rowsByKey } = await import('~/composables/chars.ts')
  if (rowsByKey.has(key)) return
  const target = aliasTarget.get(key)
  if (target)
    return navigateTo(charPath(target), { redirectCode: 302, replace: true })
})
