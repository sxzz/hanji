import { useLocalStorage } from '@vueuse/core'
import { computed, onMounted, reactive, readonly, ref } from 'vue'
import {
  DEFAULT_LOCALE,
  LOADERS,
  LOCALES,
  matchLocale,
  type Locale,
  type Messages,
} from '~/locales/index.ts'
import { zhCN } from '~/locales/zh-cn.ts'
import { LOCALE_KEY } from '~/utils/preference-restore.ts'
import { useState } from '#app'

/** Messages that have arrived; the default ships with the app. */
const loaded = reactive<Partial<Record<Locale, Messages>>>({
  'zh-CN': zhCN,
})

async function load(locale: Locale): Promise<void> {
  loaded[locale] ??= await LOADERS[locale]()
}

/** Follow one dotted key through a message tree. */
function lookup(messages: Messages | undefined, key: string): unknown {
  let value: unknown = messages
  for (const part of key.split('.')) {
    value = (value as Record<string, unknown>)?.[part]
    if (value === undefined) return undefined
  }
  return value
}

/**
 * Minimal message lookup. The call signature deliberately mirrors vue-i18n's
 * t(), so swapping in @nuxtjs/i18n later means replacing this file and nothing
 * in the components.
 */
export function useT() {
  const locale = useState<Locale>('locale', () => DEFAULT_LOCALE)

  function t(key: string, params?: Record<string, string | number>): string {
    // Falling back to the default covers both a key a translation has yet to
    // pick up and the moment before a chunk arrives
    const value = lookup(loaded[locale.value], key) ?? lookup(zhCN, key)
    if (typeof value !== 'string') return key
    if (!params) return value
    return value.replaceAll(/\{(\w+)\}/g, (whole, name: string) =>
      name in params ? String(params[name]) : whole,
    )
  }

  /** `narrow` keeps a bare enumeration; the default reads as prose. */
  const list = (items: string[], style: Intl.ListFormatStyle = 'long') =>
    new Intl.ListFormat(locale.value, { style, type: 'conjunction' }).format(
      items,
    )

  const number = (value: number) =>
    new Intl.NumberFormat(locale.value).format(value)

  return { t, list, number, locale }
}

/** The site name, with the English name only when it differs: 汉智 Hanji. */
export function useBrandName() {
  const { t } = useT()
  return computed(() =>
    t('meta.title') === t('meta.name')
      ? t('meta.title')
      : `${t('meta.title')} ${t('meta.name')}`,
  )
}

/**
 * The reader's language.
 *
 * There is one prerendered build and it is in the default locale, so the
 * choice can only be made on the client -- reading it during hydration would
 * make the markup disagree with the server. A stored choice wins; failing
 * that the browser's own list decides, in its own order of preference.
 */
export function useLocaleChoice() {
  const { locale } = useT()
  const stored = useLocalStorage<Locale | ''>(LOCALE_KEY, '')
  const ready = ref(false)

  const preferred = (): Locale | undefined =>
    (LOCALES as readonly string[]).includes(stored.value)
      ? (stored.value as Locale)
      : matchLocale(navigator.languages ?? [navigator.language])

  // Fetch during setup but switch only after mount, so hydration still
  // matches the prerendered default.
  const initial = import.meta.client ? preferred() : undefined
  const prepared =
    initial && initial !== locale.value
      ? load(initial).then(
          () => initial,
          () => undefined,
        )
      : undefined

  async function choose(next: Locale): Promise<void> {
    stored.value = next
    await load(next)
    locale.value = next
  }

  onMounted(async () => {
    const next = await prepared
    if (next) locale.value = next
    // A failed chunk still reveals the default page rather than nothing.
    ready.value = true
  })

  return { locale, choose, locales: LOCALES, ready: readonly(ready) }
}
