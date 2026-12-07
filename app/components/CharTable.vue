<script setup lang="ts">
import {
  usePreferredReducedMotion,
  useResizeObserver,
  useScroll,
} from '@vueuse/core'
import { computed, ref, useTemplateRef, watch } from 'vue'
import CharRowItem from '~/components/CharRowItem.vue'
import I18nText from '~/components/I18nText.vue'
import RegionLabel from '~/components/RegionLabel.vue'
import { injectChars } from '~/composables/chars.ts'
import { useT } from '~/composables/i18n.ts'
import { usePrefs } from '~/composables/prefs.ts'
import { LIST_PAGE_SIZES } from '#shared/listings.ts'

const chars = injectChars()
const { t, number } = useT()
const { flags, regions, tracks } = usePrefs()
const motion = usePreferredReducedMotion()

const list = ref<HTMLElement>()
const headerViewport = ref<HTMLElement>()
const scroller = useTemplateRef<HTMLElement>('scroller')
const track = useTemplateRef<HTMLElement>('track')

/**
 * Narrow screens scroll rather than crush the forms: 4.25rem per region plus
 * the thumbnail column, gap and row padding, so four columns fit a 390px phone.
 */
const tableMinWidth = computed(() => `${regions.value.length * 4.25 + 4.25}rem`)

const { x, arrivedState, measure } = useScroll(scroller)
useResizeObserver(track, () => measure())
/** Fade the right edge while more columns wait off screen. */
const clipped = computed(() => !arrivedState.right)

/** Keep the sticky header aligned with the horizontally moving data rows. */
function syncHeader() {
  if (headerViewport.value) headerViewport.value.scrollLeft = x.value
}

/** A new page or page size starts reading from the top of the table. */
function showTop() {
  // scroll-padding-top keeps the table clear of the sticky header
  list.value?.scrollIntoView({
    behavior: motion.value === 'reduce' ? 'instant' : 'smooth',
  })
}

function turnTo(page: number) {
  chars.page.value = page
  showTop()
}

/**
 * The typed page number, applied on Enter or when the field is left. v-model
 * on a number field hands over a number, or the raw text when it is empty.
 */
const draft = ref<number | string>(chars.page.value)
watch(chars.page, (page) => (draft.value = page))

function jump() {
  const typed = Math.trunc(Number(draft.value))
  if (draft.value === '' || !Number.isFinite(typed)) {
    draft.value = chars.page.value
    return
  }
  const page = Math.min(Math.max(1, typed), chars.pageCount.value)
  draft.value = page
  if (page !== chars.page.value) turnTo(page)
}
</script>

<template>
  <div
    id="chars"
    ref="list"
    tabindex="-1"
    class="border border-rule rounded-lg bg-paper outline-none"
  >
    <div
      ref="headerViewport"
      class="sticky top-[var(--nav-h)] z-10 overflow-hidden rounded-t-lg bg-paper"
    >
      <div
        class="row-grid items-center gap-2 border-b border-rule bg-paper px-2 py-2 sm:gap-3 sm:px-5"
        :class="{ 'table-track': chars.rows.value.length }"
        :style="{ '--table-min-width': tableMinWidth }"
      >
        <span />
        <div class="grid" :style="{ gridTemplateColumns: tracks }">
          <span
            v-for="region in regions"
            :key="region"
            class="text-center eyebrow !text-$c-ink-soft"
            :title="t(`region.${region}.full`)"
            ><RegionLabel :flag="flags" :region="region"
          /></span>
        </div>
      </div>
    </div>

    <div
      v-if="!chars.rows.value.length"
      class="flex flex-col items-center px-5 py-16 text-center text-sm text-mute"
    >
      <p>{{ t('table.empty') }}</p>
      <button
        type="button"
        class="focus-ring mt-4 btn-ghost bg-paper px-3 py-1.5 text-xs"
        @click="chars.reset()"
      >
        {{ t('filter.clear') }}
      </button>
    </div>

    <div
      v-else
      ref="scroller"
      role="region"
      tabindex="0"
      :aria-label="t('table.scroll')"
      class="char-table-scroll focus-ring overflow-x-auto overscroll-x-contain"
      :class="{ clipped }"
      @scroll.passive="syncHeader"
    >
      <div
        ref="track"
        class="table-track"
        :style="{ '--table-min-width': tableMinWidth }"
      >
        <CharRowItem
          v-for="row in chars.pageRows.value"
          :key="row.key"
          :row="row"
          :dimension="chars.dimension.value"
        />
      </div>
    </div>

    <nav
      v-if="chars.rows.value.length"
      class="flex flex-wrap items-center justify-between gap-3 px-3 py-3 text-sm sm:px-5"
    >
      <button
        v-if="chars.canShowAll.value"
        type="button"
        class="focus-ring mr-auto text-xs text-mute underline-offset-4 active:text-ink hover:text-ink active:underline hover:underline"
        @click="chars.paged.value = !chars.paged.value"
      >
        {{
          chars.paged.value
            ? t('table.showAll', { n: number(chars.rows.value.length) })
            : t('table.paginate')
        }}
      </button>

      <div
        class="ml-auto w-full flex flex-wrap items-center justify-end gap-3 sm:w-auto"
      >
        <label
          class="h-8 inline-flex items-center gap-1.5 border border-rule rounded-md bg-sunk px-2 text-xs text-mute"
        >
          <span>{{ t('table.perPage') }}</span>
          <select
            v-model.number="chars.pageSize.value"
            class="focus-ring min-w-11 cursor-pointer bg-transparent text-right text-xs text-ink font-mono"
            :aria-label="t('table.perPage')"
            :title="t('table.perPage')"
            @change="showTop()"
          >
            <option v-for="size in LIST_PAGE_SIZES" :key="size" :value="size">
              {{ size }}
            </option>
          </select>
        </label>

        <div
          v-if="chars.paged.value"
          class="flex items-center gap-1.5 sm:gap-2"
        >
          <button
            type="button"
            class="pager-icon focus-ring h-8 inline-flex items-center btn-pager"
            :disabled="chars.page.value <= 1"
            :aria-label="t('table.first')"
            :title="t('table.first')"
            @click="turnTo(1)"
          >
            <span
              class="i-ri-arrow-left-double-line block"
              aria-hidden="true"
            />
          </button>
          <button
            type="button"
            class="focus-ring h-8 inline-flex items-center gap-1 whitespace-nowrap btn-pager"
            :disabled="chars.page.value <= 1"
            :aria-label="t('table.prev')"
            @click="turnTo(chars.page.value - 1)"
          >
            <span
              class="i-ri-arrow-left-s-line block sm:hidden"
              aria-hidden="true"
            />
            <span class="hidden sm:inline">{{ t('table.prev') }}</span>
          </button>

          <I18nText
            :template="t('table.page')"
            class="tabular inline-flex items-center gap-1 whitespace-nowrap px-1 text-xs text-mute font-mono"
          >
            <template #page>
              <input
                v-model="draft"
                type="number"
                inputmode="numeric"
                min="1"
                :max="chars.pageCount.value"
                :aria-label="t('table.pageInput')"
                class="pager-input tabular focus-ring h-8 border border-rule rounded-md bg-sunk px-1 text-center text-xs text-ink font-mono"
                :style="{
                  width: `${String(chars.pageCount.value).length + 3}ch`,
                }"
                @keydown.enter.prevent="jump()"
                @change="jump()"
              />
            </template>
            <template #total>{{ chars.pageCount.value }}</template>
          </I18nText>
          <!-- The field above is not announced as it changes; this is -->
          <span class="sr-only" aria-live="polite">{{
            t('table.page', {
              page: chars.page.value,
              total: chars.pageCount.value,
            })
          }}</span>

          <button
            type="button"
            class="focus-ring h-8 inline-flex items-center gap-1 whitespace-nowrap btn-pager"
            :disabled="chars.page.value >= chars.pageCount.value"
            :aria-label="t('table.next')"
            @click="turnTo(chars.page.value + 1)"
          >
            <span class="hidden sm:inline">{{ t('table.next') }}</span>
            <span
              class="i-ri-arrow-right-s-line block sm:hidden"
              aria-hidden="true"
            />
          </button>
          <button
            type="button"
            class="pager-icon focus-ring h-8 inline-flex items-center btn-pager"
            :disabled="chars.page.value >= chars.pageCount.value"
            :aria-label="t('table.last')"
            :title="t('table.last')"
            @click="turnTo(chars.pageCount.value)"
          >
            <span
              class="i-ri-arrow-right-double-line block"
              aria-hidden="true"
            />
          </button>
        </div>
      </div>
    </nav>
  </div>
</template>

<style scoped>
.table-track {
  min-width: var(--table-min-width);
}

/* Square icon buttons at the height of the text ones */
.pager-icon {
  padding-inline: 0.5rem;
}

/* The page field shows only its number; the arrows crowd three digits */
.pager-input {
  appearance: textfield;
}

.pager-input::-webkit-inner-spin-button,
.pager-input::-webkit-outer-spin-button {
  margin: 0;
  appearance: none;
}

.char-table-scroll {
  scrollbar-color: var(--c-rule) transparent;
  scrollbar-width: thin;
}

.char-table-scroll.clipped {
  mask-image: linear-gradient(to left, transparent, #000 2rem);
}

@media (min-width: 640px) {
  .table-track {
    min-width: 0;
  }
}
</style>
