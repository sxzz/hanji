import { useLocalStorage } from '@vueuse/core'
import { computed } from 'vue'
import { STYLE_KEY } from '~/utils/theme.ts'
import { STYLES, type Style } from '#shared/types.ts'

/** A reading preference, so localStorage rather than the URL */
export function useStyle() {
  const stored = useLocalStorage<Style>(STYLE_KEY, 'sans')
  return computed<Style>({
    get: () => (STYLES.includes(stored.value) ? stored.value : 'sans'),
    set: (value) => (stored.value = value),
  })
}
