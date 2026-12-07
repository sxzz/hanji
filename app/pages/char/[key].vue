<script setup lang="ts">
import { computed, ref, useId, watch } from 'vue'
import OldFormHelp from '~/components/OldFormHelp.vue'
import OverprintChar from '~/components/OverprintChar.vue'
import ReadingAudio from '~/components/ReadingAudio.vue'
import RegionLabel from '~/components/RegionLabel.vue'
import StrokeOrder from '~/components/StrokeOrder.vue'
import { useCharDetail } from '~/composables/char-detail.ts'
import {
  charPath,
  morphName,
  useMorphingKey,
} from '~/composables/char-navigation.ts'
import { useT } from '~/composables/i18n.ts'
import { usePrefs } from '~/composables/prefs.ts'
import { usePageSeo } from '~/composables/seo.ts'
import { dictionaryRegionsFor } from '~/locales/index.ts'
import {
  mergeStrokeOrderChoices,
  type StrokeOrderChoice,
} from '~/utils/animcjk.ts'
import { COLUMN_LANG } from '~/utils/glyph-group.ts'
import { listPlace } from '~/utils/list-place.ts'
import { createError, useRoute } from '#app'
import { NuxtLink } from '#components'
import { definePageMeta } from '#imports'
import { charOgPath } from '#shared/brand.ts'
import { dictGroups } from '#shared/links.ts'
import {
  fontRegionOf,
  glyphSignature,
  oldFontRegionOf,
  projectSignature,
  signatureIndexOf,
} from '#shared/row.ts'
import { strokeDataRef } from '#shared/strokes.ts'
import {
  REGIONS,
  type CharRow,
  type Column,
  type Region,
} from '#shared/types.ts'
import { formatCodePoint } from '#shared/unicode.ts'

// Redirects regional forms (/char/国) to their row, so only unknown keys 404
definePageMeta({ middleware: 'char-alias' })

const route = useRoute()
const { t, list, number, locale } = useT()
const {
  flags: flagsOn,
  columns: visibleColumns,
  regions: visibleRegions,
} = usePrefs()

const key = computed(() => String(route.params.key))
const detail = await useCharDetail(key)
const row = computed(() => detail.value?.row)

if (!row.value) {
  throw createError({
    statusCode: 404,
    statusMessage: 'Character not found',
    fatal: true,
  })
}

const columns = computed<Column[]>(() =>
  visibleColumns.value.filter((column) => column !== 'old' || row.value?.old),
)

// Clearing every box compares all columns, but the boxes stay cleared
const picked = ref<Column[]>([...columns.value])
const hoveredGroup = ref<number>()
watch([key, columns], () => {
  picked.value = [...columns.value]
  hoveredGroup.value = undefined
})
const compared = computed(() =>
  picked.value.length ? picked.value : [...columns.value],
)

// Toggles the reader's own selection, never the all-columns fallback, so the
// first tick after clearing everything means "this one", not "all but this".
function toggle(group: Column[]) {
  const on = group.every((column) => picked.value.includes(column))
  picked.value = on
    ? picked.value.filter((column) => !group.includes(column))
    : columns.value.filter(
        (column) => group.includes(column) || picked.value.includes(column),
      )
}

const backTo = computed(() => listPlace.value?.fullPath ?? '/')

// Renumbered over the columns on show, so accents match the overprint
const groups = computed(() =>
  projectSignature(
    glyphSignature(row.value!),
    columns.value.map(signatureIndexOf),
  ),
)

const cells = computed(() =>
  columns.value.map((column, position) => {
    const here = row.value!
    const group = Number(groups.value[position])
    if (column === 'old') {
      const old = here.old!
      return {
        column,
        group,
        char: old.char,
        font: oldFontRegionOf(here),
        strokes: old.strokes,
        freq: old.freq ?? null,
        tier: 0,
        listing: undefined,
      }
    }
    const index = REGIONS.indexOf(column)
    return {
      column,
      group,
      char: here.chars[index]!,
      font: fontRegionOf(here, index),
      strokes: here.strokes[index]!,
      freq: here.freq?.[index] ?? null,
      tier: here.tier[index]!,
      listing: here.listing[index]!,
    }
  }),
)

const variety = computed(
  () =>
    new Set(
      cells.value
        .filter((cell) => compared.value.includes(cell.column))
        .map((cell) => cell.group),
    ).size,
)

const summary = computed(() => {
  if (compared.value.length === 1) return t('char.onePicked')
  return variety.value === 1
    ? t('char.identical')
    : t('char.variety', { n: variety.value })
})

type Cell = (typeof cells.value)[number]
interface Run {
  cell: Cell
  text: string
  from: number
  span: number
}

/** Merge neighboring cells of one table row that show the same text. */
function runs(text: (cell: Cell) => string): Run[] {
  const out: Run[] = []
  for (const [from, cell] of cells.value.entries()) {
    const value = text(cell)
    const last = out.at(-1)
    if (last?.text === value) last.span++
    else out.push({ cell, text: value, from, span: 1 })
  }
  return out
}

const tierLabel = (cell: Cell) => {
  if (cell.column === 'old') return '—'
  if (cell.listing === 'unlisted') return t('char.unlistedFallback')
  const label = t(`char.tier.${cell.column}.${cell.tier}`)
  return cell.listing === 'glossed' ? `${label} · ${t('char.glossed')}` : label
}

const singleForm = computed(
  () => new Set(cells.value.map((cell) => cell.group)).size === 1,
)

const charRuns = computed(() => runs((cell) => `${cell.char} ${cell.font}`))

// With one form there is nothing to tick, but every place it covers is named
const headerRuns = computed<Run[]>(() =>
  singleForm.value
    ? cells.value.map((cell, from) => ({ cell, text: '', from, span: 1 }))
    : charRuns.value,
)

const factRows = computed(() => [
  {
    label: t('char.codePoint'),
    class: 'tabular font-mono text-xs sm:text-sm',
    runs: runs((cell) => formatCodePoint(cell.char)),
  },
  {
    label: t('char.strokes'),
    class: 'tabular font-mono text-sm',
    runs: runs((cell) => String(cell.strokes || '—')),
  },
  {
    label: t('char.freq'),
    class: 'tabular font-mono text-sm text-mute',
    runs: runs((cell) => (cell.freq === null ? '—' : `#${number(cell.freq)}`)),
  },
  {
    label: t('char.listed'),
    class: 'text-xs break-words hyphens-auto sm:text-sm',
    runs: runs(tierLabel),
  },
])

const columnsOf = (run: Run) =>
  columns.value.slice(run.from, run.from + run.span)

// A fact cell narrower than its glyph group names its regions, so readers need
// not count positions under a merged header
const headerEdges = computed(
  () =>
    new Set([...headerRuns.value.map((run) => run.from), columns.value.length]),
)
const splitsGroup = (run: Run) =>
  !headerEdges.value.has(run.from) ||
  !headerEdges.value.has(run.from + run.span)

const headerControlPrefix = useId().replaceAll(':', '')
const headerControlId = (from: number) => `${headerControlPrefix}-${from}`
// Cells take their column header from this, not the checkbox sentence
const headerAbbr = (run: Run) =>
  columnsOf(run)
    .map((column) => t(`region.${column}.short`))
    .join(' ')
const headerLabel = (run: Run) =>
  t('char.overprintInclude', {
    regions: list(columnsOf(run).map((column) => t(`region.${column}.full`))),
  })

const strokeChoices = computed<StrokeOrderChoice[]>(() => {
  const here = row.value!
  return mergeStrokeOrderChoices(
    here.key,
    cells.value.flatMap((cell) => {
      const data = strokeDataRef(here, cell.column)
      return data ? [{ column: cell.column, char: cell.char, data }] : []
    }),
  )
})

type ReadingKind = keyof NonNullable<CharRow['readings']>
// Romanized readings inherit the page language
const READING_LANG: Record<ReadingKind, string | undefined> = {
  mandarin: undefined,
  cantonese: undefined,
  on: 'ja',
  kun: 'ja',
  korean: 'ko',
}
const readingRows = computed(() =>
  (Object.keys(READING_LANG) as ReadingKind[]).flatMap((kind) => {
    const values = row.value!.readings?.[kind] ?? []
    return values.length ? [{ kind, values, lang: READING_LANG[kind] }] : []
  }),
)

/**
 * Rows this one points to, and rows pointing here: Japan writes 缺 as 欠 and
 * Taiwan writes 着 as 著, while 欠 and 著 are rows of their own.
 */
const alsoSee = computed(() => {
  const here = row.value!
  const out: { key: string; text: string }[] = []
  const add = (key: string, text: string) => {
    if (key !== here.key && !out.some((seen) => seen.key === key))
      out.push({ key, text })
  }

  const canonicalKeys = new Set(detail.value?.canonicalKeys ?? [])
  for (const region of visibleRegions.value) {
    const char = here.chars[REGIONS.indexOf(region)]!
    if (canonicalKeys.has(char))
      add(char, t('char.alsoOut', { region: t(`region.${region}.full`), char }))
  }

  for (const other of detail.value?.namingRows ?? []) {
    const region = REGIONS[other.chars.indexOf(here.key)]
    if (region && visibleRegions.value.includes(region))
      add(
        other.key,
        t('char.alsoIn', {
          char: other.key,
          region: t(`region.${region}.full`),
        }),
      )
  }

  // Unmerged relations with one region of evidence: a hint, not an alias
  const uncertain = new Map<
    string,
    { chars: Set<string>; regions: Set<Region> }
  >()
  for (const relation of here.uncertain ?? []) {
    const evidence = relation.regions.filter((region) =>
      visibleRegions.value.includes(region),
    )
    if (evidence.length === 0) continue
    const group = uncertain.get(relation.key) ?? {
      chars: new Set<string>(),
      regions: new Set<Region>(),
    }
    group.chars.add(relation.char)
    for (const region of evidence) group.regions.add(region)
    uncertain.set(relation.key, group)
  }
  for (const [related, relation] of uncertain)
    add(
      related,
      t('char.alsoUncertain', {
        char: list([...relation.chars], 'narrow'),
        region: list(
          [...relation.regions].map((region) => t(`region.${region}.full`)),
          'narrow',
        ),
      }),
    )
  return out
})

const references = computed(() =>
  dictGroups(row.value!, {
    formRegions: visibleRegions.value,
    dictionaryRegions: dictionaryRegionsFor(locale.value, visibleRegions.value),
  }),
)

// One row per dictionary with a link per form, rather than every dictionary
// repeated under each form
const dictRows = computed(() =>
  (references.value[0]?.links ?? []).map((link) => ({
    link,
    forms: references.value.map(({ form, links }) => ({
      form,
      url: links.find((other) => other.id === link.id)!.url,
      label: t('char.dictLookup', { char: form.char, dict: link.name }),
    })),
  })),
)

const oneForm = computed(() => references.value.length === 1)

// Receives the morph from the list; left in place so going back animates too
const morphing = useMorphingKey()
const morph = computed(() =>
  morphing.value?.key === key.value ? morphName(key.value) : undefined,
)

const seoDescription = computed(() => {
  const here = row.value!
  const forms = list(
    REGIONS.map((region, index) =>
      t('meta.charForm', {
        region: t(`region.${region}.full`),
        char: here.chars[index]!,
        codePoint: formatCodePoint(here.chars[index]!),
      }),
    ),
  )
  return t('meta.charDescription', { char: key.value, forms })
})

// Canonical metadata names the row key, which regional forms redirect to
usePageSeo({
  path: () => charPath(row.value!.key),
  pageType: 'ItemPage',
  title: () => key.value,
  socialTitle: () => `${key.value} · ${t('meta.title')}`,
  description: seoDescription,
  imagePath: () => charOgPath(row.value!.key),
  imageAlt: () => t('meta.charImageAlt', { char: key.value }),
  ogType: 'article',
})
</script>

<template>
  <article v-if="row" class="flex flex-col gap-8 pb-6">
    <NuxtLink
      :to="backTo"
      :prefetch="false"
      class="focus-ring inline-flex items-center self-start gap-1.5 text-sm text-mute transition-colors duration-150 active:text-ink hover:text-ink"
    >
      <span class="i-ri-arrow-left-line block" />
      {{ t('nav.back') }}
    </NuxtLink>

    <div class="flex flex-col gap-10 md:flex-row md:items-start md:gap-12">
      <div
        class="shrink-0 self-center md:sticky md:top-[calc(var(--nav-h)_+_2rem)] md:self-start"
      >
        <h1 class="sr-only">{{ row.key }}</h1>
        <OverprintChar
          :row="row"
          :only="compared"
          :size="150"
          :morph="morph"
          :focus-group="hoveredGroup"
          with-old
          scrub
        />
      </div>

      <div class="min-w-0 flex flex-1 flex-col gap-10">
        <section>
          <div
            role="region"
            tabindex="0"
            :aria-label="t('char.compare')"
            class="focus-ring overflow-x-auto"
          >
            <table
              class="w-full border-collapse table-fixed text-left text-base"
              :style="{ minWidth: `${4.5 + columns.length * 3.5}rem` }"
            >
              <colgroup>
                <col class="w-20 sm:w-24" />
                <col v-for="column in columns" :key="column" />
              </colgroup>
              <thead>
                <tr class="border-b border-rule">
                  <!-- Names the boxes, which feed the overprint rather than hide columns -->
                  <th
                    scope="row"
                    class="py-2 pr-2 text-left eyebrow font-normal sm:pr-4"
                  >
                    {{ singleForm ? '' : t('char.overprint') }}
                  </th>
                  <th
                    v-for="run in headerRuns"
                    :key="run.from"
                    scope="col"
                    :abbr="headerAbbr(run)"
                    :colspan="run.span"
                    class="border-l border-rule/40 py-2 text-center font-normal first:border-l-0"
                  >
                    <span
                      class="inline-flex flex-wrap items-center justify-center gap-1.5 text-xs text-soft sm:text-sm"
                    >
                      <input
                        v-if="!singleForm"
                        :id="headerControlId(run.from)"
                        type="checkbox"
                        class="focus-ring size-3.5 accent-$c-g2"
                        :checked="picked.includes(run.cell.column)"
                        :aria-label="headerLabel(run)"
                        @change="toggle(columnsOf(run))"
                      />
                      <template v-for="column in columnsOf(run)" :key="column">
                        <OldFormHelp v-if="column === 'old'" />
                        <component
                          :is="singleForm ? 'span' : 'label'"
                          v-else
                          :for="
                            singleForm ? undefined : headerControlId(run.from)
                          "
                          class="inline-flex items-center"
                          :class="{ 'cursor-pointer': !singleForm }"
                          :title="t(`region.${column}.full`)"
                        >
                          <RegionLabel :flag="flagsOn" :region="column" />
                        </component>
                      </template>
                    </span>
                  </th>
                </tr>
              </thead>
              <tbody class="text-soft">
                <tr>
                  <th class="py-4" />
                  <td
                    v-for="run in charRuns"
                    :key="run.from"
                    :colspan="run.span"
                    class="border-l border-rule/40 py-4 text-center transition-opacity duration-150 first:border-l-0"
                    :class="
                      compared.includes(run.cell.column) ? '' : 'opacity-20'
                    "
                    @mouseenter="hoveredGroup = run.cell.group"
                    @mouseleave="hoveredGroup = undefined"
                  >
                    <span
                      :lang="COLUMN_LANG[run.cell.column]"
                      :class="`hanji-${run.cell.font}`"
                      class="text-[3rem] leading-none sm:text-[5rem]"
                      >{{ run.cell.char }}</span
                    >
                  </td>
                </tr>
                <tr
                  v-for="fact in factRows"
                  :key="fact.label"
                  class="border-b border-rule/60 last:border-b-0"
                >
                  <th class="py-3 pr-2 text-left eyebrow font-normal sm:pr-4">
                    {{ fact.label }}
                  </th>
                  <td
                    v-for="run in fact.runs"
                    :key="run.from"
                    :colspan="run.span"
                    class="border-l border-rule/40 px-0.5 py-3 text-center first:border-l-0"
                    :class="fact.class"
                  >
                    <span
                      v-if="splitsGroup(run)"
                      class="mb-1 flex flex-wrap justify-center gap-x-1 eyebrow"
                    >
                      <template v-for="column in columnsOf(run)" :key="column">
                        <span v-if="column === 'old'">{{
                          t('region.old.short')
                        }}</span>
                        <RegionLabel v-else :flag="flagsOn" :region="column" />
                      </template>
                    </span>
                    {{ run.text }}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <p class="mt-4 text-center text-sm text-soft">{{ summary }}</p>
        </section>

        <section
          v-if="readingRows.length || alsoSee.length"
          :aria-label="t('char.reading')"
        >
          <table class="w-full border-collapse text-left text-base">
            <tbody>
              <tr
                v-for="entry in readingRows"
                :key="entry.kind"
                class="border-b border-rule/60"
              >
                <th
                  class="w-20 py-2.5 pr-2 text-left eyebrow font-normal sm:w-24 sm:whitespace-nowrap sm:pr-4"
                >
                  {{ t(`char.${entry.kind}`) }}
                </th>
                <!-- One list per row: the readings have no columns to line up -->
                <td class="py-2.5 text-soft">
                  <ul class="flex flex-wrap">
                    <li
                      v-for="(reading, index) in entry.values"
                      :key="index"
                      :lang="entry.lang"
                      class="flex items-center"
                    >
                      <span
                        v-if="index"
                        aria-hidden="true"
                        class="px-2 text-mute"
                        >·</span
                      >{{ reading }}
                      <!-- Keyed so a new character never replays the old clip -->
                      <ReadingAudio
                        v-if="entry.kind === 'cantonese'"
                        :key="reading"
                        :reading="reading"
                      />
                    </li>
                  </ul>
                </td>
              </tr>
              <tr v-if="alsoSee.length" class="border-b border-rule/60">
                <th
                  class="w-20 py-2.5 pr-2 text-left align-middle eyebrow font-normal sm:w-24 sm:whitespace-nowrap sm:pr-4"
                >
                  {{ t('char.also') }}
                </th>
                <td class="py-2.5">
                  <span class="flex flex-wrap items-center gap-x-5 gap-y-2">
                    <NuxtLink
                      v-for="entry in alsoSee"
                      :key="entry.key"
                      :to="charPath(entry.key)"
                      class="focus-ring inline-flex items-baseline gap-2 text-sm text-soft transition-colors duration-150 active:text-ink hover:text-ink"
                    >
                      <span class="hanji-cn text-2xl leading-none">{{
                        entry.key
                      }}</span>
                      {{ entry.text }}
                    </NuxtLink>
                  </span>
                </td>
              </tr>
            </tbody>
          </table>
        </section>

        <StrokeOrder :choices="strokeChoices" />

        <section class="flex flex-col gap-3">
          <span class="eyebrow">{{ t('char.dict') }}</span>
          <ul class="grid gap-x-8 sm:grid-cols-2">
            <li
              v-for="entry in dictRows"
              :key="entry.link.id"
              class="min-h-11 flex items-center gap-1.5 border-b border-rule/60 py-1"
            >
              <!-- With a single form the name itself is the link -->
              <component
                :is="oneForm ? 'a' : 'span'"
                v-bind="
                  oneForm
                    ? {
                        href: entry.forms[0]!.url,
                        target: '_blank',
                        rel: 'noreferrer',
                      }
                    : {}
                "
                class="min-w-0 flex flex-1 items-center gap-1.5 text-sm text-soft"
                :class="{
                  'focus-ring py-1.5 transition-colors duration-150 hover:text-ink active:text-ink':
                    oneForm,
                }"
              >
                <span v-if="entry.link.region" class="eyebrow"
                  ><RegionLabel :flag="flagsOn" :region="entry.link.region"
                /></span>
                <span
                  v-else-if="entry.link.icon"
                  :class="entry.link.icon"
                  class="block shrink-0"
                />
                {{ entry.link.name }}
                <span
                  v-if="oneForm"
                  class="i-ri-external-link-line block shrink-0 text-xs opacity-50"
                />
              </component>
              <template v-if="!oneForm">
                <a
                  v-for="{ form, url, label } in entry.forms"
                  :key="form.char"
                  :href="url"
                  target="_blank"
                  rel="noreferrer"
                  :aria-label="label"
                  :title="label"
                  class="focus-ring size-9 flex shrink-0 items-center justify-center border border-rule rounded-md text-xl text-soft leading-none transition-colors duration-150 active:border-ink/30 hover:border-ink/30 active:text-ink hover:text-ink"
                >
                  <span
                    :lang="COLUMN_LANG[form.font]"
                    :class="`hanji-${form.font}`"
                    >{{ form.char }}</span
                  >
                </a>
              </template>
            </li>
          </ul>
        </section>
      </div>
    </div>
  </article>
</template>
