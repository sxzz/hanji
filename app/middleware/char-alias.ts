import { charPath } from '~/composables/char-navigation.ts'
import { defineNuxtRouteMiddleware, navigateTo, useState } from '#app'

/**
 * A character that is not a row key of its own still has a URL: /char/著
 * redirects to /char/着, /char/国 to /char/國. Anything that names no row at
 * all falls through to the page, which raises the 404.
 */
export default defineNuxtRouteMiddleware(async (to) => {
  // Only the character page uses this middleware; the check narrows the
  // typed route so `params.key` is known to exist.
  if (to.name !== 'char-key') return
  const key = decodeURIComponent(String(to.params.key))
  const hydratedDetails = useState<Record<string, unknown | null>>(
    'char-details',
    () => ({}),
  )
  if (import.meta.client && Object.hasOwn(hydratedDetails.value, key)) return

  const { aliasTarget, rowsByKey } = await import('~/composables/chars.ts')
  if (rowsByKey.has(key)) return
  const target = aliasTarget.get(key)
  if (target)
    return navigateTo(charPath(target), { redirectCode: 302, replace: true })
})
