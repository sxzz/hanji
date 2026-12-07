<script setup lang="ts">
import { useElementVisibility, useLocalStorage } from '@vueuse/core'
import { useGoatCounter } from 'goat-counter/nuxt/use-goat-counter'
import {
  computed,
  nextTick,
  onBeforeUnmount,
  ref,
  shallowRef,
  useId,
  watch,
  type ComponentPublicInstance,
} from 'vue'
import RegionChoice from '~/components/RegionChoice.vue'
import RegionLabel from '~/components/RegionLabel.vue'
import { useT } from '~/composables/i18n.ts'
import { usePrefs } from '~/composables/prefs.ts'
import { LOCALE_DICTIONARY_REGION } from '~/locales/index.ts'
import {
  ANIMCJK_HOME,
  ANIMCJK_LICENSE,
  unpackAnimCJK,
  type StrokeAnimationPath,
  type StrokeOrderChoice,
} from '~/utils/animcjk.ts'
import { GOATCOUNTER_EVENTS } from '~/utils/goatcounter.ts'
import { STROKE_SPEED_KEY } from '~/utils/preference-restore.ts'
import { loadStrokeGroup, strokeDuration } from '~/utils/stroke-data.ts'
import type { Column, Region } from '#shared/types.ts'

// AnimCJK draws on a 1024-unit square, y up from a baseline at 900.
const VIEW_BOX = '0 0 1024 1024'
const STROKE_TRANSFORM = 'matrix(1 0 0 -1 0 900)'
const REVEAL_WIDTH = 128
const CROSS_GUIDE = 'M512 0V1024M0 512H1024'
const DIAGONAL_GUIDE = 'M0 0L1024 1024M1024 0L0 1024'
const START_MARKER_RADIUS = 35
const STROKE_SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2]

const props = defineProps<{ choices: readonly StrokeOrderChoice[] }>()
const { t, locale } = useT()
const goatCounter = useGoatCounter()
const { flags: flagsOn } = usePrefs()

type Phase = 'idle' | 'playing' | 'paused' | 'done'

const selected = ref<Column>()
const sectionElement = ref<HTMLElement>()
const seen = useElementVisibility(sectionElement, { once: true })
const strokes = shallowRef<StrokeAnimationPath[]>()
const failed = ref(false)
const phase = ref<Phase>('idle')
const completed = ref(0)
const active = ref<number>()
const lengths = ref<number[]>([])
const speed = useLocalStorage(STROKE_SPEED_KEY, 1, {
  initOnMounted: true,
  writeDefaults: false,
})
const pathElements: SVGPathElement[] = []
const clipPrefix = useId().replaceAll(':', '')

let loadId = 0
let animation: Animation | undefined
let run = 0

const currentChoice = computed(
  () =>
    props.choices.find((choice) => choice.column === selected.value) ??
    props.choices[0],
)
const choiceOptions = computed<
  {
    value: Column
    parts: { region?: Region; suffix?: string }[]
    title: string
  }[]
>(() =>
  props.choices.map((choice) => ({
    value: choice.column,
    parts: choice.columns.map((column) =>
      column === 'old'
        ? {
            suffix: t('region.old.short'),
          }
        : { region: column },
    ),
    title: choice.columns
      .map((column) =>
        column === 'old' ? t('region.old.full') : t(`region.${column}.full`),
      )
      .join(' + '),
  })),
)
const singleChoiceOption = computed(() =>
  choiceOptions.value.length === 1 ? choiceOptions.value[0] : undefined,
)
const loadKey = computed(() => {
  const choice = currentChoice.value
  return choice ? `${choice.groupKey}:${choice.variant}` : ''
})
const total = computed(() => strokes.value?.length ?? 0)
const current = computed(() =>
  active.value === undefined ? completed.value : active.value + 1,
)
const progressLabel = computed(() =>
  t('char.strokeProgress', { current: current.value, total: total.value }),
)
const playLabel = computed(() => {
  if (phase.value === 'playing') return t('char.strokePause')
  if (phase.value === 'done') return t('char.strokeReplay')
  return t('char.strokePlay')
})
const playIcon = computed(() => {
  if (phase.value === 'playing') return 'i-ri-pause-fill'
  if (phase.value === 'done') return 'i-ri-replay-line'
  return 'i-ri-play-fill'
})
const clipPathId = (index: number) => `${clipPrefix}-stroke-${index}`
const clipPathUrl = (index: number) => `url(#${clipPathId(index)})`

function selectPreferred() {
  const preferred = LOCALE_DICTIONARY_REGION[locale.value]
  const next = props.choices.find((choice) =>
    choice.columns.includes(preferred),
  )
  if (next) selected.value = next.column
  else if (!props.choices.some((choice) => choice.column === selected.value))
    selected.value = props.choices[0]?.column
}

function setPathElement(
  element: Element | ComponentPublicInstance | null,
  index: number,
) {
  if (element instanceof SVGPathElement) pathElements[index] = element
}

function stop(next: Phase = 'idle') {
  run++
  animation?.cancel()
  animation = undefined
  active.value = undefined
  phase.value = next
}

async function load() {
  const choice = currentChoice.value
  if (!choice) return
  const id = ++loadId
  stop()
  failed.value = false
  strokes.value = undefined
  completed.value = 0
  pathElements.length = 0

  const group = await loadStrokeGroup(choice.groupKey).catch(() => undefined)
  if (id !== loadId) return
  const packed = group?.variants[choice.variant]
  if (!packed) {
    failed.value = true
    return
  }
  const next = unpackAnimCJK(packed)
  strokes.value = next
  await nextTick()
  if (id === loadId)
    lengths.value = next.map(
      (_, index) => pathElements[index]?.getTotalLength() ?? 0,
    )
}

async function play() {
  if (phase.value === 'playing') {
    animation?.pause()
    phase.value = 'paused'
    return
  }
  if (phase.value === 'paused' && animation) {
    phase.value = 'playing'
    animation.play()
    return
  }

  goatCounter?.event(...GOATCOUNTER_EVENTS.strokePlay)
  if (phase.value === 'done') completed.value = 0
  const thisRun = ++run
  phase.value = 'playing'
  const reducedMotion = window.matchMedia(
    '(prefers-reduced-motion: reduce)',
  ).matches

  for (let index = completed.value; index < total.value; index++) {
    if (thisRun !== run) return
    const element = pathElements[index]
    const length = lengths.value[index]
    if (!element || !length) {
      completed.value = index + 1
      continue
    }

    active.value = index
    // Reveal the active path before animating it: waiting paths stay hidden
    // so their round dash caps don't show as stray dots.
    await nextTick()
    if (thisRun !== run) return
    animation = element.animate(
      { strokeDashoffset: [length, 0] },
      {
        duration: reducedMotion ? 1 : strokeDuration(length),
        easing: 'linear',
        fill: 'forwards',
      },
    )
    animation.playbackRate = speed.value
    try {
      await animation.finished
    } catch {
      return
    }
    if (thisRun !== run) return
    completed.value = index + 1
    await nextTick()
    animation.cancel()
    animation = undefined
  }

  animation = undefined
  active.value = undefined
  phase.value = 'done'
}

function step(delta: -1 | 1) {
  const target = Math.max(0, Math.min(total.value, current.value + delta))
  stop(target === total.value ? 'done' : 'idle')
  completed.value = target
}

watch(
  () =>
    props.choices
      .map(
        (choice) =>
          `${choice.column}:${choice.columns.join('+')}:${choice.variant}`,
      )
      .join(','),
  selectPreferred,
  { immediate: true },
)
watch(locale, selectPreferred)
watch(speed, (value) => animation?.updatePlaybackRate(value))
watch([seen, loadKey], () => {
  if (seen.value) load()
})
onBeforeUnmount(() => stop())
</script>

<template>
  <section
    v-if="choices.length"
    ref="sectionElement"
    aria-labelledby="stroke-order-title"
    :aria-busy="!strokes && !failed"
  >
    <div
      class="mb-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-3"
    >
      <div class="min-w-0 flex flex-wrap items-center gap-3">
        <h2 id="stroke-order-title" class="eyebrow font-normal">
          {{ t('char.strokeOrder') }}
        </h2>
        <RegionChoice
          v-if="choiceOptions.length > 1 && selected"
          v-model="selected"
          :group-label="t('char.strokeOrder')"
          :options="choiceOptions"
        />
        <span
          v-else-if="singleChoiceOption"
          class="max-w-full inline-flex flex-wrap items-center gap-x-1.5 gap-y-1 eyebrow text-mute"
          :title="singleChoiceOption.title"
        >
          <span class="sr-only">{{ singleChoiceOption.title }}</span>
          <span
            v-for="(part, index) in singleChoiceOption.parts"
            :key="`${part.region ?? ''}:${part.suffix ?? ''}:${index}`"
            class="inline-flex items-center gap-1 whitespace-nowrap"
            aria-hidden="true"
          >
            <RegionLabel
              v-if="part.region"
              :flag="flagsOn"
              :region="part.region"
            />
            <span v-if="part.suffix">{{ part.suffix }}</span>
          </span>
        </span>
      </div>
      <p class="text-xs text-mute">
        {{ t('common.labeled', { label: t('char.strokeSource'), value: '' }) }}
        <a
          :href="ANIMCJK_HOME"
          target="_blank"
          rel="noreferrer"
          class="focus-ring underline decoration-rule underline-offset-4 active:decoration-current hover:decoration-current"
          >AnimCJK</a
        >
        ·
        <a
          :href="ANIMCJK_LICENSE"
          target="_blank"
          rel="noreferrer"
          class="focus-ring underline decoration-rule underline-offset-4 active:decoration-current hover:decoration-current"
          >Arphic Public License</a
        >
      </p>
    </div>

    <div
      v-if="failed"
      class="flex items-center justify-between gap-4 border-y border-rule py-4 text-sm text-soft"
    >
      <span>{{ t('char.strokeError') }}</span>
      <button
        type="button"
        class="focus-ring shrink-0 border border-rule rounded-md px-3 py-1.5 text-ink transition-colors active:border-ink/30 hover:border-ink/30"
        @click="load"
      >
        {{ t('char.strokeRetry') }}
      </button>
    </div>

    <div
      v-else-if="!strokes"
      role="status"
      class="stroke-skeleton"
      :aria-label="t('char.strokeLoading')"
    >
      <div
        class="stroke-board mx-auto aspect-square max-w-64 w-full animate-pulse sm:mx-0"
      />
    </div>

    <div
      v-else
      class="grid gap-5 sm:grid-cols-[minmax(13rem,16rem)_1fr] sm:items-start sm:gap-8"
    >
      <div class="stroke-board mx-auto aspect-square max-w-64 w-full">
        <svg
          :viewBox="VIEW_BOX"
          class="block size-full"
          role="img"
          :aria-label="
            t('char.strokeDiagram', {
              char: currentChoice?.char ?? '',
              total,
            })
          "
        >
          <g class="stroke-guides" aria-hidden="true">
            <path :d="CROSS_GUIDE" />
            <path class="stroke-guide-diagonal" :d="DIAGONAL_GUIDE" />
          </g>
          <g :transform="STROKE_TRANSFORM">
            <defs>
              <clipPath
                v-for="(stroke, index) in strokes"
                :id="clipPathId(index)"
                :key="stroke.order"
                clipPathUnits="userSpaceOnUse"
              >
                <path :d="stroke.outline" />
              </clipPath>
            </defs>
            <g class="stroke-underlay" aria-hidden="true">
              <path
                v-for="stroke in strokes"
                :key="stroke.order"
                :d="stroke.outline"
              />
            </g>
            <g class="stroke-completed" aria-hidden="true">
              <path
                v-for="(stroke, index) in strokes"
                :key="stroke.order"
                :d="stroke.outline"
                :class="{ 'stroke-visible': index < completed }"
              />
            </g>
            <g class="stroke-reveal">
              <path
                v-for="(stroke, index) in strokes"
                :key="stroke.order"
                :ref="(element) => setPathElement(element, index)"
                :d="stroke.d"
                :clip-path="clipPathUrl(index)"
                :class="{ 'stroke-current': active === index }"
                :style="{
                  strokeWidth: REVEAL_WIDTH,
                  strokeDasharray: lengths[index],
                  strokeDashoffset: index < completed ? 0 : lengths[index],
                }"
              />
            </g>
          </g>
        </svg>
      </div>

      <div class="min-w-0 flex flex-col justify-center gap-5">
        <div class="flex flex-col gap-2">
          <span class="tabular self-end eyebrow" aria-live="polite">
            {{ progressLabel }}
          </span>
          <div
            class="grid gap-1"
            :style="{ gridTemplateColumns: `repeat(${total}, minmax(0, 1fr))` }"
            aria-hidden="true"
          >
            <span
              v-for="stroke in strokes"
              :key="stroke.order"
              class="h-0.5 transition-colors duration-150"
              :class="
                active === stroke.order - 1
                  ? 'bg-$c-g1'
                  : stroke.order <= completed
                    ? 'bg-$c-ink'
                    : 'bg-$c-rule'
              "
            />
          </div>
        </div>

        <div class="flex flex-wrap items-center gap-x-4 gap-y-2">
          <div class="max-w-full min-w-0 flex flex-wrap items-center gap-2">
            <div class="flex shrink-0 items-center gap-2">
              <button
                type="button"
                class="focus-ring size-9 flex-center border border-rule rounded-md text-soft transition-colors disabled:cursor-not-allowed active:border-ink/30 hover:border-ink/30 active:text-ink hover:text-ink disabled:opacity-30"
                :disabled="current === 0"
                :aria-label="t('char.strokePrevious')"
                :title="t('char.strokePrevious')"
                @click="step(-1)"
              >
                <span class="i-ri-arrow-left-s-line block" />
              </button>
              <button
                type="button"
                class="focus-ring h-9 min-w-24 inline-flex items-center justify-center gap-2 rounded-md bg-ink px-4 text-sm text-paper transition-opacity active:opacity-80 hover:opacity-80"
                @click="play"
              >
                <span :class="playIcon" class="block" />
                {{ playLabel }}
              </button>
              <button
                type="button"
                class="focus-ring size-9 flex-center border border-rule rounded-md text-soft transition-colors disabled:cursor-not-allowed active:border-ink/30 hover:border-ink/30 active:text-ink hover:text-ink disabled:opacity-30"
                :disabled="current >= total"
                :aria-label="t('char.strokeNext')"
                :title="t('char.strokeNext')"
                @click="step(1)"
              >
                <span class="i-ri-arrow-right-s-line block" />
              </button>
            </div>
            <label
              class="h-9 inline-flex shrink-0 items-center gap-1.5 border border-rule rounded-md bg-sunk px-2 text-xs text-mute"
            >
              <span>{{ t('char.strokeSpeed') }}</span>
              <select
                v-model.number="speed"
                class="focus-ring min-w-11 cursor-pointer bg-transparent text-right text-xs text-ink font-mono"
                :aria-label="t('char.strokeSpeed')"
                :title="t('char.strokeSpeed')"
              >
                <option v-for="value in STROKE_SPEEDS" :key="value" :value>
                  {{ value }}×
                </option>
              </select>
            </label>
          </div>
          <p class="min-w-0 flex-1 basis-32 text-xs text-mute leading-relaxed">
            {{ t('char.strokeHint') }}
          </p>
        </div>

        <div
          class="stroke-steps sm:order-first"
          role="list"
          :aria-label="
            t('char.strokeSteps', {
              char: currentChoice?.char ?? '',
              total,
            })
          "
        >
          <div
            v-for="(stroke, index) in strokes"
            :key="stroke.order"
            class="stroke-step aspect-square"
            role="listitem"
            :aria-label="
              t('char.strokeProgress', {
                current: stroke.order,
                total,
              })
            "
          >
            <svg :viewBox="VIEW_BOX" class="block size-full" aria-hidden="true">
              <g class="stroke-step-guides">
                <path :d="CROSS_GUIDE" />
              </g>
              <g :transform="STROKE_TRANSFORM">
                <g class="stroke-step-previous">
                  <path
                    v-for="previous in strokes.slice(0, index)"
                    :key="previous.order"
                    :d="previous.outline"
                  />
                </g>
                <path class="stroke-step-current" :d="stroke.outline" />
                <circle
                  class="stroke-step-start"
                  :cx="stroke.start[0]"
                  :cy="stroke.start[1]"
                  :r="START_MARKER_RADIUS"
                />
              </g>
            </svg>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.stroke-board {
  border: 1px solid var(--c-rule);
  background: var(--c-paper-sunk);
}

/* Screen-pixel guides, independent of the 1024-unit viewBox. */
.stroke-guides path,
.stroke-step-guides path {
  fill: none;
  stroke: var(--c-rule);
  stroke-width: 1.5px;
  vector-effect: non-scaling-stroke;
}

.stroke-guides .stroke-guide-diagonal {
  stroke-dasharray: 5px 5px;
}

.stroke-steps {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(4.5rem, 100%), 1fr));
}

.stroke-step {
  min-width: 0;
  background: var(--c-paper-sunk);
  box-shadow: inset 0 0 0 0.5px var(--c-rule);
}

.stroke-step-guides path {
  stroke-width: 1px;
  stroke-dasharray: 2px 2px;
}

.stroke-step-previous,
.stroke-step-current {
  shape-rendering: geometricPrecision;
}

.stroke-step-previous {
  fill: var(--c-ink-mute);
  opacity: 0.7;
}

.stroke-step-current {
  fill: var(--c-ink);
}

.stroke-step-start {
  fill: var(--c-g1);
}

.stroke-underlay,
.stroke-completed,
.stroke-reveal {
  shape-rendering: geometricPrecision;
}

.stroke-reveal {
  fill: none;
  stroke: var(--c-ink);
  stroke-linecap: round;
  stroke-linejoin: round;
}

.stroke-underlay {
  fill: var(--c-ink-mute);
  opacity: 0.14;
}

html.dark .stroke-underlay {
  opacity: 0.3;
}

.stroke-completed path {
  visibility: hidden;
}

.stroke-completed .stroke-visible {
  visibility: visible;
}

.stroke-completed {
  fill: var(--c-ink);
}

.stroke-reveal path {
  visibility: hidden;
}

.stroke-reveal .stroke-current {
  visibility: visible;
  will-change: stroke-dashoffset;
}

.stroke-skeleton {
  animation: stroke-skeleton-delay 0s 100ms backwards;
}

/* Fast loads finish before the skeleton would flash. */
@keyframes stroke-skeleton-delay {
  from {
    visibility: hidden;
  }
}
</style>
