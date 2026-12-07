<script setup lang="ts">
import {
  onClickOutside,
  onKeyStroke,
  useElementBounding,
  useElementHover,
  useMediaQuery,
  useWindowSize,
} from '@vueuse/core'
import { computed, ref, useId, useTemplateRef, watch } from 'vue'
import { useT } from '~/composables/i18n.ts'
import { LOCALE_OLD_FORM_WIKIPEDIA } from '~/locales/index.ts'

defineSlots<{ default?: (props: { describedby: string }) => unknown }>()

const { t, locale } = useT()
const descriptionId = useId()
const root = useTemplateRef<HTMLElement>('root')
const card = useTemplateRef<HTMLElement>('card')

// Hover only counts for a real pointer: touch browsers emulate mouseenter on
// tap, and iOS swallows the click when that reveals content.
const canHover = useMediaQuery('(hover: hover)')
const hovered = useElementHover(root, { delayLeave: 120 })
const focused = ref(false)
const pinned = ref(false)
const dismissed = ref(false)

const open = computed(
  () =>
    !dismissed.value &&
    ((canHover.value && hovered.value) || focused.value || pinned.value),
)

watch([hovered, focused], ([hover, focus]) => {
  if (!hover && !focus) {
    pinned.value = false
    dismissed.value = false
  }
})
// relatedTarget, because a focus-within check between focusout and focusin
// would hide the card while focus is moving into it.
function leaveFocus(event: FocusEvent) {
  focused.value = !!root.value?.contains(event.relatedTarget as Node | null)
}
onClickOutside(root, () => (pinned.value = false))
onKeyStroke('Escape', () => {
  if (open.value) dismissed.value = true
})

watch(
  open,
  (shown) => {
    if (shown) card.value?.showPopover()
    else card.value?.hidePopover()
  },
  { flush: 'post' },
)

const GAP = 8
const WIDTH = 230
const anchor = useElementBounding(root)
const cardBox = useElementBounding(card)
const viewport = useWindowSize()
const position = computed(() => {
  const width = Math.min(WIDTH, viewport.width.value - GAP * 2)
  const left = Math.min(
    Math.max(anchor.left.value + anchor.width.value / 2 - width / 2, GAP),
    viewport.width.value - width - GAP,
  )
  const below = anchor.top.value - GAP - cardBox.height.value < GAP
  return {
    left: `${left}px`,
    top: `${below ? anchor.bottom.value + GAP : anchor.top.value - GAP}px`,
    width: `${width}px`,
    transform: below ? undefined : 'translateY(-100%)',
  }
})
</script>

<template>
  <span
    ref="root"
    class="inline-flex"
    @click="pinned = true"
    @focusin="focused = true"
    @focusout="leaveFocus"
  >
    <slot :describedby="descriptionId">
      <button
        type="button"
        class="old-form-trigger focus-ring"
        :aria-label="t('region.old.full')"
        :aria-describedby="descriptionId"
        :aria-expanded="open"
      >
        {{ t('region.old.short') }}
      </button>
    </slot>

    <div ref="card" popover="manual" class="old-form-card" :style="position">
      <p :id="descriptionId">{{ t('region.old.description') }}</p>
      <a
        :href="LOCALE_OLD_FORM_WIKIPEDIA[locale]"
        class="old-form-link focus-ring"
        target="_blank"
        rel="noopener noreferrer"
      >
        <span>{{ t('region.old.wikipedia') }}</span>
        <span
          class="i-ri-external-link-line block shrink-0"
          aria-hidden="true"
        />
      </a>
    </div>
  </span>
</template>

<style scoped>
.old-form-trigger {
  padding: 0 0.125rem;
  color: inherit;
  text-decoration: underline dotted var(--c-rule);
  text-underline-offset: 0.2em;
  cursor: help;
}

.old-form-trigger:active,
.old-form-trigger[aria-expanded='true'] {
  color: var(--c-ink);
  text-decoration-color: currentColor;
}
@media (hover: hover) {
  .old-form-trigger:hover {
    color: var(--c-ink);
    text-decoration-color: currentColor;
  }
}

.old-form-card {
  position: fixed;
  inset: auto;
  margin: 0;
  padding: 0.625rem 0.75rem;
  border: 1px solid var(--c-rule);
  border-radius: 6px;
  background: var(--c-paper);
  box-shadow: 0 8px 20px rgb(0 0 0 / 0.06);
  color: var(--c-ink-soft);
  font-family: var(--font-ui);
  font-size: 0.75rem;
  line-height: 1.5;
  text-align: start;
  white-space: normal;
}

.old-form-link {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  margin-top: 0.25rem;
  color: var(--c-ink);
  text-decoration: underline;
  text-decoration-color: var(--c-rule);
  text-underline-offset: 0.18em;
}

.old-form-link:active {
  text-decoration-color: currentColor;
}
@media (hover: hover) {
  .old-form-link:hover {
    text-decoration-color: currentColor;
  }
}
</style>
