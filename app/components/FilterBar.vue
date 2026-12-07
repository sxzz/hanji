<script setup lang="ts">
import { computed, ref, useId } from 'vue'
import PatternChip from '~/components/PatternChip.vue'
import RegionChoice from '~/components/RegionChoice.vue'
import RegionLabel from '~/components/RegionLabel.vue'
import RegionOption from '~/components/RegionOption.vue'
import SegChoice from '~/components/SegChoice.vue'
import VarietyChip from '~/components/VarietyChip.vue'
import {
  injectChars,
  SORT_KEYS,
  type Dimension,
  type SortKey,
} from '~/composables/chars.ts'
import { useT } from '~/composables/i18n.ts'
import { usePrefs } from '~/composables/prefs.ts'
import { groupColor } from '~/utils/glyph-group.ts'
import { hanNumber } from '~/utils/han-number.ts'
import { listingOptionsFor } from '#shared/listings.ts'
import {
  DEFAULT_PATTERN_CHOICES,
  serializePatternChoices,
  varietyChoice,
} from '#shared/patterns.ts'
import {
  COLUMNS,
  FREQUENCY_REGIONS,
  REGIONS,
  type Region,
} from '#shared/types.ts'

const chars = injectChars()
const { t, list, number, locale } = useT()
const { flags, columns: visibleColumns, regions: visibleRegions } = usePrefs()

const dimensions = computed<
  { value: Dimension; label: string; title: string }[]
>(() => [
  { value: 'glyph', label: t('filter.glyph'), title: t('filter.glyphHint') },
  { value: 'cp', label: t('filter.cp'), title: t('filter.cpHint') },
])

const sorts = computed(() =>
  SORT_KEYS.map((value) => {
    const label = t(`sort.${value}`)
    const active = chars.sortKey.value === value
    const direction = t(`sort.${chars.order.value}`)
    return {
      value,
      label,
      suffix: active ? (chars.order.value === 'asc' ? '↑' : '↓') : undefined,
      title: active ? `${label} · ${direction}` : undefined,
      ariaLabel: active ? list([label, direction]) : label,
    }
  }),
)

const sortModel = computed<SortKey>({
  get: () => chars.sortKey.value,
  set: (value) => {
    chars.sortKey.value = value
    chars.order.value = 'asc'
  },
})

function reverseSort() {
  chars.order.value = chars.order.value === 'asc' ? 'desc' : 'asc'
}

const regionChoices = <T extends Region>(regions: readonly T[]) =>
  COLUMNS.filter((column): column is T =>
    (regions as readonly string[]).includes(column),
  ).map((region) => ({
    value: region,
    parts: [{ region }],
    title: t(`region.${region}.full`),
  }))
const frequencyRegions = computed(() => regionChoices(FREQUENCY_REGIONS))
const strokeRegions = computed(() => regionChoices(REGIONS))

/** Regions sharing each form of a partition signature, in group order. */
function partition(signature: string) {
  const groups = new Map<string, Region[]>()
  for (const [index, group] of [...signature].entries()) {
    const region = visibleRegions.value[index]
    if (region) groups.set(group, [...(groups.get(group) ?? []), region])
  }
  return [...groups].map(([group, regions]) => ({
    group: Number(group),
    regions,
  }))
}

/** Read a partition as “Mainland+Taiwan | Hong Kong+Japan”. */
function patternLabel(signature: string): string {
  const groups = partition(signature)
    .map(({ regions }) =>
      regions.map((region) => t(`region.${region}.full`)).join('+'),
    )
    .join(' | ')
  return `${groups} · ${t('filter.matched', {
    n: number(chars.counts.value[signature] ?? 0),
  })}`
}

// A selected choice stays visible at zero so it can be turned off
const varieties = computed(() => {
  const selected = new Set(chars.patterns.value)
  return chars.patternGroups.value
    .map(({ variety, patterns: allPatterns }) => {
      const broad = varietyChoice(variety)
      const active = selected.has(broad)
      const partial =
        !active && allPatterns.some((pattern) => selected.has(pattern))
      const patterns = allPatterns.filter(
        (pattern) =>
          (allPatterns.length > 1 && pattern in chars.counts.value) ||
          selected.has(pattern),
      )
      return {
        variety,
        label:
          variety === 1
            ? t('filter.identical', {
                n: hanNumber(visibleRegions.value.length, locale.value),
              })
            : t('filter.variety', {
                n: hanNumber(variety, locale.value),
              }),
        count: allPatterns.reduce(
          (total, pattern) => total + (chars.counts.value[pattern] ?? 0),
          0,
        ),
        active,
        partial,
        patterns,
        allPatterns,
      }
    })
    .filter((group) => group.count > 0 || group.active || group.partial)
})

const exactPatterns = computed(() =>
  varieties.value.flatMap((group) => group.patterns),
)

/*
 * The chips only show colored runs, so a line below spells out the pattern
 * under the pointer or focus, else the one last selected. A title tooltip
 * alone never reaches touch screens.
 */
const pointedPattern = ref<string>()
const focusedPattern = ref<string>()
const chosenPattern = ref<string>()

const describedPattern = computed(() => {
  const shown = exactPatterns.value
  return (
    [pointedPattern.value, focusedPattern.value, chosenPattern.value].find(
      (signature) => signature && shown.includes(signature),
    ) ?? shown.find((signature) => chars.patterns.value.includes(signature))
  )
})

const legend = computed(() => {
  const signature = describedPattern.value
  if (!signature) return
  const groups = partition(signature)
  return {
    groups: groups.map((entry) => ({
      ...entry,
      color:
        groups.length === 1 ? 'var(--c-ink-mute)' : groupColor(entry.group),
    })),
    count: t('filter.matched', {
      n: number(chars.counts.value[signature] ?? 0),
    }),
  }
})

function togglePattern(signature: string) {
  chosenPattern.value = chars.patterns.value.includes(signature)
    ? undefined
    : signature
  chars.togglePattern(signature)
}

function pointAt(event: PointerEvent, signature?: string) {
  if (event.pointerType !== 'touch') pointedPattern.value = signature
}

const [lo, hi] = chars.strokeBounds
const strokeLow = computed({
  get: () => chars.strokes.value[0],
  set: (value: number) =>
    (chars.strokes.value = [
      Math.min(Math.max(value || lo, lo), chars.strokes.value[1]),
      chars.strokes.value[1],
    ]),
})
const strokeHigh = computed({
  get: () => chars.strokes.value[1],
  set: (value: number) =>
    (chars.strokes.value = [
      chars.strokes.value[0],
      Math.max(Math.min(value || hi, hi), chars.strokes.value[0]),
    ]),
})

const listingOptions = computed(() =>
  listingOptionsFor(visibleColumns.value).map((entry) => {
    if (entry.kind === 'old') {
      const title = t('region.old.full')
      return {
        ...entry,
        title,
        ariaLabel: title,
        parts: flags.value
          ? [{ region: entry.region, suffix: t('region.old.short') }]
          : [{ suffix: title }],
      }
    }
    const label = t(`char.tier.${entry.region}.${entry.tier}`)
    const title = t(`region.${entry.region}.full`)
    return {
      ...entry,
      title,
      ariaLabel: `${title} ${label}`,
      parts: [{ region: entry.region, suffix: label }],
    }
  }),
)

/*
 * Phones show search and sort and fold the rest behind a disclosure, which
 * counts the folded filters that are in effect. Wider screens hide the toggle
 * in CSS, so prerendering needs no viewport.
 */
const expanded = ref(false)
const foldedId = useId()
const foldedIds = ['strokes', 'common', 'tier', 'dimension', 'pattern']
  .map((name) => `${foldedId}-${name}`)
  .join(' ')

const foldedActive = computed(
  () =>
    [
      chars.strokes.value[0] !== lo || chars.strokes.value[1] !== hi,
      chars.common.value.length > 0,
      chars.tiers.value.length > 0,
      chars.dimension.value !== 'glyph',
      serializePatternChoices(chars.patterns.value) !==
        serializePatternChoices(DEFAULT_PATTERN_CHOICES),
    ].filter(Boolean).length,
)

function toggleTier(id: string) {
  const chosen = new Set(chars.tiers.value)
  if (chosen.has(id)) chosen.delete(id)
  else chosen.add(id)
  chars.tiers.value = [...chosen]
}

function toggleRegion(region: string) {
  const chosen = new Set(chars.common.value)
  if (chosen.has(region)) chosen.delete(region)
  else chosen.add(region)
  chars.common.value = [...chosen]
}
</script>

<template>
  <div class="filter-form text-sm" :class="{ folded: !expanded }">
    <div class="filter-line filter-line-first">
      <button
        type="button"
        class="filter-toggle focus-ring chip gap-1.5 chip-off text-xs"
        :aria-expanded="expanded"
        :aria-controls="foldedIds"
        :aria-label="
          foldedActive
            ? t('filter.moreActive', { n: number(foldedActive) })
            : t('filter.more')
        "
        @click="expanded = !expanded"
      >
        <span class="i-ri-equalizer-line block" aria-hidden="true" />
        {{ t('filter.more') }}
        <span
          v-if="foldedActive"
          class="filter-badge tabular font-mono"
          aria-hidden="true"
          >{{ number(foldedActive) }}</span
        >
        <span
          class="filter-chevron i-ri-arrow-down-s-line block"
          aria-hidden="true"
        />
      </button>

      <span
        role="status"
        class="filter-count tabular text-xs text-mute font-mono"
      >
        {{ t('filter.matched', { n: number(chars.rows.value.length) }) }}
      </span>

      <label class="filter-field">
        <span class="filter-label eyebrow">{{ t('filter.search') }}</span>
        <input
          v-model="chars.query.value"
          type="search"
          class="filter-control focus-ring h-7 w-full border border-rule rounded-md bg-sunk px-2.5 text-sm sm:w-60 placeholder:text-mute"
          :placeholder="t('filter.searchPlaceholder')"
        />
      </label>

      <div :id="`${foldedId}-strokes`" class="filter-field filter-folded">
        <span class="filter-label eyebrow">{{ t('filter.strokes') }}</span>
        <div class="filter-control flex flex-wrap items-center gap-1.5">
          <RegionChoice
            v-model="chars.strokeRegion.value"
            :group-label="t('filter.strokes')"
            :options="strokeRegions"
          />
          <span class="flex shrink-0 items-center gap-2">
            <input
              v-model.number="strokeLow"
              type="number"
              :min="lo"
              :max="hi"
              :aria-label="t('filter.strokeMin')"
              class="tabular focus-ring h-7 w-14 border border-rule rounded-md bg-sunk px-2 text-center text-xs font-mono"
            />
            <span class="text-mute">–</span>
            <input
              v-model.number="strokeHigh"
              type="number"
              :min="lo"
              :max="hi"
              :aria-label="t('filter.strokeMax')"
              class="tabular focus-ring h-7 w-14 border border-rule rounded-md bg-sunk px-2 text-center text-xs font-mono"
            />
          </span>
        </div>
      </div>
    </div>

    <div class="filter-line">
      <div :id="`${foldedId}-common`" class="filter-field filter-folded">
        <span class="filter-label eyebrow">{{ t('filter.common') }}</span>
        <div class="filter-control flex gap-1">
          <RegionOption
            v-for="region in visibleRegions"
            :key="region"
            :active="chars.common.value.includes(region)"
            :label="t(`region.${region}.full`)"
            :parts="[{ region }]"
            @select="toggleRegion(region)"
          />
        </div>
      </div>

      <div class="filter-field">
        <span class="filter-label eyebrow">{{ t('sort.label') }}</span>
        <span class="filter-control flex flex-wrap items-center gap-1.5">
          <SegChoice
            v-model="sortModel"
            :options="sorts"
            @repeat="reverseSort"
          />
          <!-- Stroke sorting reuses the region beside the stroke range -->
          <RegionChoice
            v-if="chars.sortKey.value === 'freq'"
            v-model="chars.freqRegion.value"
            :group-label="t('sort.freqRegion')"
            :options="frequencyRegions"
          />
        </span>
      </div>

      <button
        v-if="chars.dirty.value"
        type="button"
        class="filter-clear focus-ring min-h-7 text-xs text-mute underline-offset-4 active:text-ink hover:text-ink active:underline hover:underline"
        @click="chars.reset()"
      >
        {{ t('filter.clear') }}
      </button>
    </div>

    <div
      :id="`${foldedId}-tier`"
      class="filter-field filter-field-start filter-folded"
    >
      <span class="filter-label h-7 flex items-center eyebrow">{{
        t('filter.tier')
      }}</span>
      <div class="filter-control flex flex-wrap items-center gap-x-3 gap-y-2">
        <RegionOption
          v-for="option in listingOptions"
          :key="option.id"
          :active="chars.tiers.value.includes(option.id)"
          :label="option.ariaLabel"
          :parts="option.parts"
          :title="option.title"
          @select="toggleTier(option.id)"
        />
      </div>
    </div>

    <div :id="`${foldedId}-dimension`" class="filter-field filter-folded">
      <span class="filter-label eyebrow">{{ t('filter.dimension') }}</span>
      <div class="filter-control">
        <SegChoice v-model="chars.dimension.value" :options="dimensions" />
      </div>
    </div>

    <!-- Broad “N forms” choices on the first row, exact partitions on the second -->
    <div
      :id="`${foldedId}-pattern`"
      class="pattern-field filter-field filter-field-start filter-folded"
    >
      <span class="filter-label h-7 flex items-center eyebrow">{{
        t('filter.pattern')
      }}</span>
      <div class="filter-control flex flex-col gap-2">
        <div class="flex flex-wrap items-center gap-1.5">
          <VarietyChip
            v-for="group in varieties"
            :key="group.variety"
            :label="group.label"
            :count="group.count"
            :active="group.active"
            :partial="group.partial"
            @toggle="chars.toggleVariety(group.variety, group.allPatterns)"
          />
        </div>

        <div class="flex flex-wrap items-center gap-1.5">
          <PatternChip
            v-for="signature in exactPatterns"
            :key="signature"
            :signature="signature"
            :count="chars.counts.value[signature] ?? 0"
            :active="chars.patterns.value.includes(signature)"
            :label="patternLabel(signature)"
            @toggle="togglePattern(signature)"
            @pointerenter="pointAt($event, signature)"
            @pointerleave="pointAt($event)"
            @focus="focusedPattern = signature"
            @blur="focusedPattern = undefined"
          />
        </div>

        <!-- Each chip's accessible name already carries this text -->
        <p
          v-if="exactPatterns.length"
          class="pattern-legend text-xs text-soft"
          aria-hidden="true"
        >
          <template v-if="legend">
            <template
              v-for="(entry, index) in legend.groups"
              :key="entry.group"
            >
              <span v-if="index" class="text-mute">|</span>
              <span class="inline-flex items-center gap-1 whitespace-nowrap">
                <span
                  class="pattern-swatch"
                  :style="{ background: entry.color }"
                />
                <template
                  v-for="(region, position) in entry.regions"
                  :key="region"
                >
                  <span v-if="position" class="text-mute">+</span>
                  <RegionLabel :flag="flags" :region="region" />
                </template>
              </span>
            </template>
            <span class="tabular text-mute font-mono"
              >· {{ legend.count }}</span
            >
          </template>
          <span v-else class="text-mute">{{ t('filter.patternHint') }}</span>
        </p>
      </div>
    </div>
  </div>
</template>

<style scoped>
/* A field that opens a row gets a fixed label width so controls on the left
   edge align; a field joining a row sizes its label to its word. */
.filter-form {
  --filter-label-width: 4.5rem;
  --filter-column-gap: 0.5rem;

  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.filter-line {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.filter-field {
  display: flex;
  min-width: 0;
  align-items: center;
  column-gap: var(--filter-column-gap);
}

.filter-field-start {
  align-items: flex-start;
}

.filter-label {
  flex: none;
  width: var(--filter-label-width);
}

.filter-control {
  min-width: 0;
  flex: 1;
}

.pattern-legend {
  display: flex;
  min-height: 1.25rem;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.25rem 0.5rem;
}

.pattern-swatch {
  width: 0.625rem;
  height: 0.625rem;
  flex: none;
  border-radius: 2px;
}

.filter-count {
  order: -1;
  align-self: flex-end;
}

.filter-clear {
  align-self: flex-end;
}

.filter-badge {
  min-width: 1rem;
  height: 1rem;
  padding-inline: 0.25rem;
  border-radius: 999px;
  background: var(--c-ink);
  color: var(--c-paper);
  font-size: 0.625rem;
  line-height: 1rem;
  text-align: center;
}

.filter-chevron {
  transition: rotate 150ms ease;
}

.filter-toggle[aria-expanded='true'] .filter-chevron {
  rotate: 180deg;
}

/* The toggle shares the count's row, above the search it unfolds below */
@media (max-width: 639.98px) {
  .filter-line-first {
    flex-flow: row wrap;
    align-items: center;
  }

  .filter-line-first > .filter-field {
    flex-basis: 100%;
  }

  .filter-toggle {
    order: -2;
  }

  .filter-line-first .filter-count {
    margin-left: auto;
    align-self: auto;
  }

  .folded .filter-folded {
    display: none;
  }
}

@media (min-width: 640px) {
  .filter-form {
    --filter-label-width: 5rem;
    --filter-column-gap: 0.75rem;
  }

  .filter-line {
    flex-flow: row wrap;
    align-items: center;
    column-gap: 1.25rem;
  }

  .filter-line .filter-field,
  .filter-line .filter-control {
    flex: none;
  }

  .filter-toggle {
    display: none;
  }

  .filter-count {
    order: 1;
    align-self: auto;
    margin-left: auto;
  }

  .filter-clear {
    align-self: auto;
    margin-left: auto;
  }
}

/* Once the whole search row fits, inline labels shrink to their copy */
@media (min-width: 46rem) {
  .filter-line .filter-field ~ .filter-field .filter-label {
    width: auto;
  }
}
</style>
