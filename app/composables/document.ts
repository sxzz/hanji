import { useLocalStorage } from '@vueuse/core'
import { nextTick, ref, watch, watchEffect } from 'vue'
import { useLocaleChoice, useT } from '~/composables/i18n.ts'
import { useStyle } from '~/composables/style.ts'
import {
  fontHeadLinks,
  fontNoscript,
  fontUrl,
  settleFontPreloads,
} from '~/utils/font-stylesheets.ts'
import { revealRestoredPreferences } from '~/utils/preference-restore.ts'
import { COLOR_KEY, themeColorMeta, type ColorMode } from '~/utils/theme.ts'
import { useAppConfig, useHead } from '#app'

export interface DocumentHeadOptions {
  /**
   * Unhashed font files the current page should fetch before its CSS asks
   * for them.
   */
  fontPreloads?: () => readonly string[]
}

/**
 * Root-document state shared by app.vue and error.vue; Nuxt renders error.vue
 * instead of app.vue, so both must finish what the head script started and
 * link the same fonts.
 */
export function useDocumentHead({
  fontPreloads = () => [],
}: DocumentHeadOptions = {}): void {
  const { t, locale } = useT()
  const style = useStyle()
  const colorMode = useLocalStorage<ColorMode>(COLOR_KEY, 'auto')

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

  const { fontUrls } = useAppConfig()
  if (import.meta.client) settleFontPreloads(document, fontUrls)
  useHead({
    htmlAttrs: {
      lang: () => locale.value,
      'data-style': () => style.value,
    },
    link: () => [
      ...fontHeadLinks(fontUrls, import.meta.server, fontPreloads()),
      ...(serifWanted.value
        ? [
            {
              rel: 'stylesheet' as const,
              href: fontUrl(fontUrls, 'fonts-serif.css'),
            },
          ]
        : []),
    ],
    noscript: [{ innerHTML: fontNoscript(fontUrls) }],
    meta: () => [
      // Unhead owns these tags and would revert direct DOM edits.
      themeColorMeta('light', colorMode.value),
      themeColorMeta('dark', colorMode.value),
      { name: 'application-name', content: t('meta.title') },
      { name: 'apple-mobile-web-app-title', content: t('meta.title') },
    ],
  })
}
