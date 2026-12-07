import { useLocalStorage } from '@vueuse/core'
import { nextTick, ref, watch, watchEffect } from 'vue'
import { useLocaleChoice, useT } from '~/composables/i18n.ts'
import { usePrefs } from '~/composables/prefs.ts'
import { useStyle } from '~/composables/style.ts'
import { revealRestoredPreferences } from '~/utils/preference-restore.ts'
import { COLOR_KEY, themeColorMeta, type ColorMode } from '~/utils/theme.ts'
import { useHead } from '#app'

/**
 * Root-document state shared by app.vue and error.vue; Nuxt renders error.vue
 * instead of app.vue, so both must finish what the head script started.
 */
export function useDocumentHead(): void {
  const { t, locale } = useT()
  const style = useStyle()
  const colorMode = useLocalStorage<ColorMode>(COLOR_KEY, 'auto')

  // VueUse finds no instance inside a Vapor component and would read storage
  // during hydration, so the shared preferences are first set up from here.
  usePrefs()

  // The prerendered page is always the default locale. If the head script hid
  // it, reveal it once the translated DOM is in place.
  const { ready } = useLocaleChoice()
  if (import.meta.client)
    watch(
      ready,
      async (ready) => {
        if (!ready) return
        await nextTick()
        revealRestoredPreferences(locale.value)
      },
      { flush: 'post' },
    )

  // The serif @font-face rules weigh ~140 KB, so they load on first use. Keep
  // them linked afterwards: unlinking would drop faces already on screen.
  const serifWanted = ref(false)
  watchEffect(() => {
    if (style.value === 'serif') serifWanted.value = true
  })

  useHead({
    htmlAttrs: {
      lang: () => locale.value,
      'data-style': () => style.value,
    },
    link: () =>
      serifWanted.value
        ? [{ rel: 'stylesheet', href: '/fonts/fonts-serif.css' }]
        : [],
    meta: () => [
      // Unhead owns these tags and would revert direct DOM edits.
      themeColorMeta('light', colorMode.value),
      themeColorMeta('dark', colorMode.value),
      { name: 'application-name', content: t('meta.title') },
      { name: 'apple-mobile-web-app-title', content: t('meta.title') },
    ],
  })
}
