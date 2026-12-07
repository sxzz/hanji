<script setup vapor lang="ts">
import { computed, ref, useTemplateRef, watch } from 'vue'
import LitRegions from '~/components/LitRegions.vue'
import PwaInstallPrompt from '~/components/PwaInstallPrompt.vue'
import RegionLabel from '~/components/RegionLabel.vue'
import {
  charPath,
  morphName,
  opensElsewhere,
  useMorphingKey,
  useMorphTo,
} from '~/composables/char-navigation.ts'
import {
  HERO_ROW,
  injectChars,
  rowsByKey,
  rowsNaming,
} from '~/composables/chars.ts'
import { useT } from '~/composables/i18n.ts'
import {
  useOverprintCycle,
  useOverprintPlates,
} from '~/composables/overprint.ts'
import { usePrefs } from '~/composables/prefs.ts'
import { hanNumber } from '~/utils/han-number.ts'
import { firstHan } from '~/utils/unicode.ts'
import { useState } from '#app'
import { ClientOnly, NuxtLink } from '#components'
import { overprintDense } from '#shared/overprint.ts'
import { projectSignature } from '#shared/row.ts'
import { REGIONS, type CharRow } from '#shared/types.ts'

const chars = injectChars()
const { t, list, locale } = useT()
const { flags, outline, regions: visibleRegions, regionIndices } = usePrefs()
const split = ref(false)

/**
 * The character is typed onto the stack itself through an invisible input,
 * which an IME, a mobile keyboard and Tab all need. It holds raw text because
 * that is what a composition hands over.
 */
const typed = ref('')
const composing = ref(false)
const focused = ref(false)
const field = useTemplateRef<HTMLInputElement>('field')

// A key rather than a row, so the hydration payload carries one character and
// a typed character survives a trip to a detail page and back.
const heroKey = useState('hero-char', () => HERO_ROW.key)
const shown = computed<CharRow>(() => rowsByKey.get(heroKey.value) ?? HERO_ROW)

/** The last character asked for, when the dataset does not have it. */
const missing = ref<string>()

// The field empties as soon as it is read, so every entry is read the same
// way. Text without a Han character is a composition still being romanized.
watch(typed, (text) => {
  const char = firstHan(text)
  if (!char) return
  const row = rowsByKey.get(char) ?? rowsNaming(char)[0]
  if (row) heroKey.value = row.key
  missing.value = row ? undefined : char
  typed.value = ''
})

const signature = computed(() =>
  projectSignature(shown.value.glyph, regionIndices.value),
)

/** One persistent node per region, moved by CSS between stack and row. */
const forms = computed(() =>
  visibleRegions.value.map((region, position) => ({
    region,
    char: shown.value.chars[REGIONS.indexOf(region)]!,
    group: Number(signature.value[position]),
    /** Shared forms draw once while stacked and duplicate when split. */
    lead: signature.value.indexOf(signature.value[position]!) === position,
  })),
)

const groups = computed(() => [
  ...new Set(forms.value.map((form) => form.group)),
])

// Separated, the row already shows every form, so the walk is off.
const cycle = useOverprintCycle(groups, {
  enabled: () => !split.value,
  scrub: () => !split.value,
})

const plates = useOverprintPlates({
  row: shown,
  columns: visibleRegions,
  groups,
  commonRegions: () => chars.common.value,
  resting: () =>
    !split.value && !cycle.scrubbing.value && cycle.lit.value === undefined,
})

// At this size a dense stack of fills turns gray; outlines keep each plate's
// own strokes in its color. A uniform character has no plates to tell apart.
const outlined = computed(
  () =>
    outline.value ||
    (groups.value.length > 1 &&
      overprintDense(shown.value, visibleRegions.value)),
)

// A press that turned into a drag must not also open the phone keyboard.
function focusField() {
  if (!cycle.dragged.value) field.value?.focus()
}

const caret = computed(() => focused.value && !composing.value && !split.value)

/** Whose form is lit while the walk runs. */
const litRegions = computed(() =>
  cycle.lit.value === undefined
    ? []
    : forms.value
        .filter((form) => form.group === cycle.lit.value)
        .map((form) => form.region),
)

const label = computed(() =>
  list(
    forms.value.map((form) =>
      t('common.labeled', {
        label: t(`region.${form.region}.full`),
        value: form.char,
      }),
    ),
    'narrow',
  ),
)

/** The standfirst describes the partition on show, left to right. */
const body = computed(() => {
  const named = (region: string) => t(`region.${region}.full`)
  const byGroup = new Map<number, string[]>()
  for (const form of forms.value)
    byGroup.set(form.group, [
      ...(byGroup.get(form.group) ?? []),
      named(form.region),
    ])
  const regionGroups = [...byGroup.values()]
  const everywhere = list(visibleRegions.value.map((region) => named(region)))

  if (regionGroups.length === 1) return t('hero.same', { regions: everywhere })
  if (regionGroups.every((group) => group.length === 1))
    return t('hero.allDiffer', { regions: everywhere })

  const alone = regionGroups.filter((group) => group.length === 1).flat()
  const parts = regionGroups
    .filter((group) => group.length > 1)
    .map((group) => t('hero.share', { regions: list(group) }))
  if (alone.length === 1) parts.push(t('hero.only', { region: alone[0]! }))
  else if (alone.length > 1)
    parts.push(t('hero.rest', { regions: list(alone) }))

  return t('hero.mixed', { parts: parts.join(t('hero.join')) })
})

function toggle() {
  split.value = !split.value
}

// The stack morphs into the detail page; separated there is no single stack.
const morphing = useMorphingKey()
const morphTo = useMorphTo()
const morph = computed(() =>
  morphing.value?.from === 'hero' && morphing.value.key === shown.value.key
    ? morphName(shown.value.key)
    : undefined,
)

async function open(event: MouseEvent) {
  if (split.value || opensElsewhere(event)) return
  event.preventDefault()
  await morphTo(shown.value.key, 'hero')
}

async function openFromField(event: KeyboardEvent) {
  // The Enter that confirms an IME candidate belongs to the composition
  if (composing.value || event.isComposing) return
  event.preventDefault()
  await morphTo(shown.value.key, 'hero')
}
</script>

<template>
  <section
    class="hero grid gap-8 sm:grid-cols-[auto_minmax(0,1fr)] sm:items-center"
    :class="{ split }"
    :style="{ '--n': forms.length }"
  >
    <div class="hero-stage">
      <!-- The field sits beside the stack, not in it: role="img" would hide it -->
      <div class="hero-well" :class="{ editing: focused }">
        <div
          class="hero-plane overprint"
          :class="{
            outlined,
            fanned: cycle.hovering.value,
            scrubbing: cycle.scrubbing.value,
          }"
          :style="{
            '--fan-step': cycle.fan.value,
            '--overprint-opacity': plates.opacity.value,
            viewTransitionName: morph,
          }"
          :aria-label="label"
          role="img"
          v-on="cycle.on"
          @click="focusField()"
        >
          <div
            v-for="(form, index) in forms"
            :key="form.region"
            class="hero-form overprint-layer"
            :class="{
              duplicate: !form.lead,
              dimmed:
                cycle.lit.value !== undefined && form.group !== cycle.lit.value,
              emphasized: plates.commonGroups.value.has(form.group),
              subdued:
                plates.commonGroups.value.size > 0 &&
                !plates.commonGroups.value.has(form.group),
            }"
            :style="{
              '--i': index,
              '--layer-color': plates.colorOf(form.group),
              '--arrival-delay': `${index * 90}ms`,
            }"
            aria-hidden="true"
          >
            <!-- Keyed on the character so only changed plates restamp -->
            <Transition name="restamp" appear>
              <span
                :key="form.char"
                :class="`hanji-${form.region}`"
                class="hero-glyph"
                >{{ form.char }}</span
              >
            </Transition>
            <span class="hero-label eyebrow">
              <RegionLabel :flag="flags" :region="form.region" />
            </span>
          </div>
        </div>

        <input
          ref="field"
          v-model="typed"
          class="hero-input"
          type="text"
          :aria-label="t('hero.field')"
          :tabindex="split ? -1 : undefined"
          autocomplete="off"
          autocapitalize="off"
          autocorrect="off"
          spellcheck="false"
          @focus="focused = true"
          @blur="focused = false"
          @compositionstart="composing = true"
          @compositionend="composing = false"
          @keydown.enter="openFromField"
        />

        <!-- A native caret at this font size would be a 176px bar -->
        <span v-if="caret" class="hero-caret" aria-hidden="true" />
      </div>

      <p class="hero-hint eyebrow">
        <LitRegions
          v-if="litRegions.length"
          :columns="litRegions"
          :color="plates.colorOf(cycle.lit.value!)"
        />
        <template v-else-if="missing">{{
          t('hero.missing', { char: missing })
        }}</template>
        <template v-else>
          <span class="hint-fine">{{ t('hero.fieldHint') }}</span>
          <span class="hint-coarse">{{ t('hero.fieldHintTouch') }}</span>
        </template>
      </p>
    </div>

    <div class="max-w-lg">
      <h2 class="text-2xl leading-snug sm:text-3xl">
        {{ t('hero.title', { n: hanNumber(groups.length, locale) }) }}
      </h2>
      <p class="mt-3 text-sm text-soft leading-relaxed sm:text-base">
        {{ body }}
      </p>

      <div class="mt-4 flex flex-wrap items-center gap-2">
        <button
          v-if="forms.length > 1"
          type="button"
          class="focus-ring inline-flex items-center gap-1.5 btn-ghost px-3 py-1.5 text-sm"
          :aria-pressed="split"
          @click="toggle"
        >
          <span
            :class="split ? 'i-ri-stack-line' : 'i-ri-layout-column-line'"
            class="block"
          />
          {{ split ? t('hero.merge') : t('hero.split') }}
        </button>

        <NuxtLink
          :to="charPath(shown.key)"
          class="focus-ring inline-flex items-center gap-1.5 btn-ghost px-3 py-1.5 text-sm"
          @click="open"
        >
          <span class="i-ri-arrow-right-line block" />
          {{ t('hero.detail') }}
        </NuxtLink>

        <ClientOnly>
          <PwaInstallPrompt variant="hero" class="inline-flex sm:hidden" />
        </ClientOnly>
      </div>
    </div>
  </section>
</template>

<style scoped>
.hero {
  --hero-duration: 420ms;
  --hero-ease: cubic-bezier(0.32, 0.72, 0, 1);

  /* One separated form and the fixed step between forms. The stack is the
     same nodes scaled up to --stack-size. */
  --stack-size: 11rem;
  --form-em: 3.5;
  --form-size: calc(var(--form-em) * 1rem);
  --form-step: 3.25rem;
  /* --stack-size / --form-size; CSS cannot divide lengths */
  --stack-scale: calc(11 / var(--form-em));
}

@media (min-width: 360px) {
  .hero {
    --form-em: 4;
    --form-step: 4.25rem;
  }
}

.hero-stage {
  box-sizing: border-box;
  display: flex;
  min-width: 0;
  max-width: 100%;
  flex-direction: column;
  align-items: center;
  padding: 0.5rem;
}

.hero-well {
  position: relative;
  width: 100%;
}

/* Sized to the character so only it takes the pointer and morphs */
.hero-plane {
  position: relative;
  width: var(--stack-size);
  max-width: 100%;
  height: var(--stack-size);
  margin-inline: auto;
}

.hero:not(.split) .hero-plane {
  cursor: text;
  touch-action: pan-y;
}

.hero-form {
  --split-x: calc((var(--i) - (var(--n) - 1) / 2) * var(--form-step));

  position: absolute;
  top: 50%;
  left: 50%;
  width: var(--form-size);
  height: var(--form-size);
  margin-top: calc(var(--form-size) / -2);
  margin-left: calc(var(--form-size) / -2);
  /* Replaces overprint.css's shorthand, so the fan's translate is repeated */
  transition:
    color var(--hero-duration) var(--hero-ease),
    opacity 160ms ease,
    translate 420ms var(--overprint-spring),
    top var(--hero-duration) var(--hero-ease),
    left var(--hero-duration) var(--hero-ease);
}

.hero-form.duplicate {
  opacity: 0;
}

/* Absolute so the outgoing and incoming character share the square */
.hero-glyph {
  position: absolute;
  display: grid;
  inset: 0;
  place-items: center;
  font-size: var(--form-size);
  line-height: 1;
  transform: scale(var(--stack-scale));
  transform-origin: center;
  transition: transform var(--hero-duration) var(--hero-ease);
}

/* `transform` is repeated so a plate changed mid-split keeps scaling */
.restamp-enter-active,
.restamp-appear-active {
  transition:
    opacity 300ms ease,
    translate 420ms cubic-bezier(0.22, 1, 0.36, 1),
    transform var(--hero-duration) var(--hero-ease);
}

.restamp-leave-active {
  transition:
    opacity 260ms ease,
    translate 380ms var(--hero-ease),
    transform var(--hero-duration) var(--hero-ease);
}

.restamp-enter-from {
  opacity: 0;
  translate: 1.5rem 0;
}

.restamp-leave-to {
  opacity: 0;
  translate: -2rem 0;
}

.restamp-appear-from {
  opacity: 0;
}

.restamp-appear-active {
  transition-delay: var(--arrival-delay);
}

.hero-label {
  position: absolute;
  top: calc(100% + 0.25rem);
  left: 50%;
  opacity: 0;
  white-space: nowrap;
  transform: translate(-50%, -0.375rem);
  transition:
    opacity 160ms ease,
    transform 280ms var(--hero-ease);
}

/* Covers the stack so a phone scrolls it into view for the keyboard, but
   leaves the pointer to the stack. The IME draws its own composition. */
.hero-input {
  position: absolute;
  z-index: 1;
  inset: 0;
  width: 100%;
  height: 100%;
  border: 0;
  background: none;
  color: transparent;
  caret-color: transparent;
  font-family: inherit;
  font-size: 1rem;
  outline: none;
  pointer-events: none;
  text-align: center;
}

/* A phone only offers Paste for a press on the field itself */
@media (pointer: coarse) {
  .hero-well.editing .hero-input {
    pointer-events: auto;
  }
}

.hero-input::selection {
  background: transparent;
}

/* The caret is the field's only focus indication */
.hero-caret {
  position: absolute;
  top: 50%;
  left: calc(50% + var(--stack-size) / 2 + 0.375rem);
  width: 2px;
  height: 54%;
  animation: hero-blink 1.1s step-end infinite;
  background: var(--c-ink);
  translate: 0 -50%;
}

.hero-hint {
  /* Two lines, so swapping messages never moves the standfirst */
  width: max-content;
  max-width: min(16rem, 100%);
  min-height: 2.25rem;
  margin-top: 0.875rem;
  text-align: center;
  text-wrap: balance;
  word-break: auto-phrase;
}

.hint-coarse {
  display: none;
}

@media (pointer: coarse) {
  .hint-fine {
    display: none;
  }

  .hint-coarse {
    display: inline;
  }
}

.hero.split .hero-form {
  left: calc(50% + var(--split-x));
  top: calc(50% - 0.5rem);
  opacity: 1;
  color: var(--c-ink);
  mix-blend-mode: normal;
}

.hero.split .hero-glyph {
  transform: scale(1);
}

.hero.split .hero-label {
  opacity: 1;
  transform: translate(-50%, 0);
  transition-delay: 140ms;
}

.hero:not(.split) .hero-plane.outlined .hero-glyph {
  color: transparent;
  -webkit-text-stroke: clamp(0.65px, 0.009em, 1.35px) var(--layer-color);
}

@keyframes hero-blink {
  50% {
    opacity: 0;
  }
}

@media (min-width: 640px) {
  .hero {
    --form-em: 4.5;
    --form-step: 5.25rem;
  }

  .hero-stage {
    width: 12rem;
    transition: width var(--hero-duration) var(--hero-ease);
  }

  .hero.split .hero-stage {
    width: calc(var(--form-size) + (var(--n) - 1) * var(--form-step) + 1rem);
  }
}

@media (min-width: 1024px) {
  .hero {
    --form-em: 5.5;
    --form-step: 6.5rem;
  }
}
</style>
