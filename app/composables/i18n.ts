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

const loaded = reactive<Partial<Record<Locale, Messages>>>({
  'zh-CN': zhCN,
})

async function load(locale: Locale): Promise<void> {
  loaded[locale] ??= await LOADERS[locale]()
}

function lookup(messages: Messages | undefined, key: string): unknown {
  let value: unknown = messages
  for (const part of key.split('.')) {
    value = (value as Record<string, unknown>)?.[part]
    if (value === undefined) return undefined
  }
  return value
}

/** Mirrors vue-i18n's t() so @nuxtjs/i18n could replace this file alone */
export function useT() {
  const locale = useState<Locale>('locale', () => DEFAULT_LOCALE)

  function t(key: string, params?: Record<string, string | number>): string {
    // Covers untranslated keys and the moment before a chunk arrives
    const value = lookup(loaded[locale.value], key) ?? lookup(zhCN, key)
    if (typeof value !== 'string') return key
    if (!params) return value
    return value.replaceAll(/\{(\w+)\}/g, (whole, name: string) =>
      name in params ? String(params[name]) : whole,
    )
  }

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
 * The only prerendered build is in the default locale, so the choice is made
 * after mount: stored choice first, then the browser's list.
 */
export function useLocaleChoice() {
  const { locale } = useT()
  const stored = useLocalStorage<Locale | ''>(LOCALE_KEY, '')
  const ready = ref(false)

  const preferred = (): Locale | undefined =>
    (LOCALES as readonly string[]).includes(stored.value)
      ? (stored.value as Locale)
      : matchLocale(navigator.languages ?? [navigator.language])

  // Switch only after mount so hydration matches the prerendered default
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
    ready.value = true
  })

  return { locale, choose, locales: LOCALES, ready: readonly(ready) }
}
