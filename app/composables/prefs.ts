import { createSharedComposable, useLocalStorage } from '@vueuse/core'
import { computed } from 'vue'
import { useT } from '~/composables/i18n.ts'
import {
  COLUMN_MODE_KEY,
  FLAGS_KEY,
  HIDDEN_KEY,
  OUTLINE_KEY,
} from '~/utils/preference-restore.ts'
import {
  applyKoreanColumnDefault,
  COLUMNS,
  DEFAULT_HIDDEN_COLUMNS,
  REGIONS,
  type Column,
  type Region,
} from '#shared/types.ts'

const isColumn = (value: string): value is Column =>
  (COLUMNS as readonly string[]).includes(value)

/**
 * Reader display preferences, shared by every component. Storage is read
 * after mount so hydration matches the prerendered defaults; the head script
 * hides the page until then when the stored state differs.
 *
 * Hidden columns are stored rather than shown ones. Until the reader customizes
 * them, Korea follows the interface language: shown in Korean, hidden elsewhere.
 */
export const usePrefs = createSharedComposable(() => {
  const { locale } = useT()
  const storage = { initOnMounted: true }
  const flags = useLocalStorage(FLAGS_KEY, false, storage)
  const outline = useLocalStorage(OUTLINE_KEY, false, storage)
  const hidden = useLocalStorage<string[]>(
    HIDDEN_KEY,
    [...DEFAULT_HIDDEN_COLUMNS],
    storage,
  )
  const mode = useLocalStorage<'default' | 'custom'>(
    COLUMN_MODE_KEY,
    'default',
    storage,
  )

  const off = computed<Set<Column>>(() => {
    const stored =
      mode.value === 'default'
        ? applyKoreanColumnDefault(hidden.value, locale.value === 'ko-KR')
        : hidden.value.filter(isColumn)
    const chosen = new Set(stored)
    // Hiding every region leaves nothing to compare, so ignore such a value.
    return REGIONS.every((region) => chosen.has(region))
      ? new Set(DEFAULT_HIDDEN_COLUMNS)
      : chosen
  })

  /** Columns on show, in display order. */
  const columns = computed(() =>
    COLUMNS.filter((column) => !off.value.has(column)),
  )
  const regions = computed(() =>
    columns.value.filter((column): column is Region => column !== 'old'),
  )
  /** The same regions as indices into REGIONS, which is how tuples are read. */
  const regionIndices = computed(() =>
    regions.value.map((region) => REGIONS.indexOf(region)),
  )
  const showOld = computed(() => !off.value.has('old'))
  const tracks = computed(
    () => `repeat(${regions.value.length}, minmax(0, 1fr))`,
  )

  const shown = (column: Column) => !off.value.has(column)
  const locked = (column: Column) =>
    column !== 'old' && shown(column) && regions.value.length === 1

  function toggleColumn(column: Column): void {
    if (locked(column)) return
    mode.value = 'custom'
    const chosen = new Set(off.value)
    if (chosen.has(column)) chosen.delete(column)
    else chosen.add(column)
    hidden.value = COLUMNS.filter((entry) => chosen.has(entry))
  }

  return {
    flags,
    outline,
    columns,
    regions,
    regionIndices,
    showOld,
    tracks,
    shown,
    locked,
    toggleColumn,
  }
})
