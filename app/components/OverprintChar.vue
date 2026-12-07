<script setup vapor lang="ts">
import { computed } from 'vue'
import LitRegions from '~/components/LitRegions.vue'
import { useT } from '~/composables/i18n.ts'
import {
  useOverprintCycle,
  useOverprintPlates,
} from '~/composables/overprint.ts'
import { usePrefs } from '~/composables/prefs.ts'
import {
  fontRegionOf,
  glyphSignature,
  oldFontRegionOf,
  projectSignature,
  signatureIndexOf,
} from '#shared/row.ts'
import { REGIONS, type CharRow, type Column } from '#shared/types.ts'

const props = defineProps<{
  row: CharRow
  /** Font size in px, or any CSS length. */
  size: number | string
  /** A view-transition-name for the whole stack. */
  morph?: string
  /** Columns to stack; omit to take every one on offer. */
  only?: readonly Column[]
  /** Include Japan's pre-reform form, which the detail page compares too. */
  withOld?: boolean
  /** Keep this glyph group vivid and hold the other layers back. */
  focusGroup?: number
  /** Favor forms listed in these regions while the stack is at rest. */
  commonRegions?: readonly string[]
  /** Let a press-and-drag pull the layers out of register by hand. */
  scrub?: boolean
}>()

const { list } = useT()
const {
  outline: outlineOn,
  columns: visibleColumns,
  regions: visibleRegions,
} = usePrefs()

// Groups are numbered over every column on show, not just the drawn ones, so
// colors line up with a table that shows them all.
const basis = computed(() =>
  (props.withOld ? visibleColumns.value : visibleRegions.value).filter(
    (column) => column !== 'old' || props.row.old,
  ),
)

const drawn = computed(() => {
  const groups = projectSignature(
    glyphSignature(props.row),
    basis.value.map(signatureIndexOf),
  )
  return basis.value.flatMap((column, position) =>
    !props.only || props.only.includes(column)
      ? [{ column, group: Number(groups[position]) }]
      : [],
  )
})

// One layer per group: drawing a shared shape twice would darken it
const layers = computed(() => {
  const row = props.row
  const seen = new Map<number, { char: string; font: string; group: number }>()
  for (const { column, group } of drawn.value) {
    if (seen.has(group)) continue
    if (column === 'old') {
      seen.set(group, {
        char: row.old!.char,
        font: oldFontRegionOf(row),
        group,
      })
    } else {
      const index = REGIONS.indexOf(column)
      seen.set(group, {
        char: row.chars[index]!,
        font: fontRegionOf(row, index),
        group,
      })
    }
  }
  return [...seen.values()]
})
const layerGroups = computed(() => layers.value.map((layer) => layer.group))

// No `title`: its tooltip would cover the walk through the forms
const label = computed(() =>
  list(
    layers.value.map((layer) => layer.char),
    'narrow',
  ),
)

const cycle = useOverprintCycle(layerGroups, { scrub: () => props.scrub })

// A group pinned by the page outranks the stack's own walk
const focused = computed(() => {
  const group = props.focusGroup ?? cycle.lit.value
  return group !== undefined && layerGroups.value.includes(group)
    ? group
    : undefined
})

const { opacity, colorOf, commonGroups } = useOverprintPlates({
  row: () => props.row,
  columns: basis,
  drawn: () => drawn.value.map((entry) => entry.column),
  groups: layerGroups,
  commonRegions: () => props.commonRegions ?? [],
  resting: () => focused.value === undefined && !cycle.scrubbing.value,
})

// Only the walk is named under the stack; a group pinned from the page is
// already under the reader's pointer.
const litColumns = computed(() =>
  drawn.value
    .filter((entry) => entry.group === cycle.lit.value)
    .map((entry) => entry.column),
)
</script>

<template>
  <span
    class="overprint"
    :class="{
      outlined: outlineOn,
      fanned: cycle.hovering.value,
      scrubbable: scrub && layers.length > 1,
      scrubbing: cycle.scrubbing.value,
    }"
    :style="{
      '--size': typeof size === 'number' ? `${size}px` : size,
      '--n': layers.length,
      '--fan-step': cycle.fan.value,
      '--overprint-opacity': opacity,
      viewTransitionName: morph,
    }"
    :aria-label="label"
    role="img"
    v-on="cycle.on"
  >
    <span
      v-for="(layer, index) in layers"
      :key="layer.group"
      class="layer overprint-layer"
      :class="[
        `hanji-${layer.font}`,
        {
          dimmed: focused !== undefined && layer.group !== focused,
          emphasized: commonGroups.has(layer.group),
          subdued: commonGroups.size > 0 && !commonGroups.has(layer.group),
        },
      ]"
      :style="{
        '--i': index,
        '--layer-color': colorOf(layer.group),
      }"
      aria-hidden="true"
      >{{ layer.char }}</span
    >

    <!-- Takes no room, so the stack's square stays what layouts measure -->
    <LitRegions
      v-if="litColumns.length"
      class="lit"
      :columns="litColumns"
      :color="colorOf(cycle.lit.value!)"
      aria-hidden="true"
    />
  </span>
</template>

<style scoped>
/* Color, blending and the fan live in styles/overprint.css */
.overprint {
  position: relative;
  display: inline-grid;
  width: var(--size);
  height: var(--size);
  font-size: var(--size);
  line-height: 1;
}

.layer {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
}

/* On paper, since it overlaps whatever sits below the stack */
.lit {
  position: absolute;
  top: calc(100% + 0.3rem);
  left: 50%;
  padding: 0 0.25rem;
  border-radius: 3px;
  background: var(--c-paper);
  pointer-events: none;
  translate: -50% 0;
}

/* The floor keeps the stroke visible on 32px row thumbnails */
.outlined .layer {
  color: transparent;
  -webkit-text-stroke: clamp(0.65px, 0.009em, 1.35px) var(--layer-color);
}
</style>
