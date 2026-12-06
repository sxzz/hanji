<script setup lang="ts">
import { computed } from 'vue'
import RegionLabel from '~/components/RegionLabel.vue'
import { usePrefs } from '~/composables/prefs.ts'
import type { Region } from '#shared/types.ts'

type RegionOptionPart = {
  region?: Region
  suffix?: string
}

const props = withDefaults(
  defineProps<{
    active: boolean
    disabled?: boolean
    label: string
    parts: readonly RegionOptionPart[]
    size?: 'compact' | 'default'
    title?: string
  }>(),
  {
    disabled: false,
    size: 'default',
    title: undefined,
  },
)

defineEmits<{ select: [] }>()

const { flags } = usePrefs()
const iconOnly = computed(
  () => props.parts.length === 1 && !props.parts[0]?.suffix,
)
</script>

<template>
  <!-- Flags are content, not state: selection lives on the edge and surface -->
  <button
    type="button"
    class="region-option focus-ring"
    :class="[
      active ? 'region-option-active' : 'region-option-resting',
      `region-option-${size}`,
      iconOnly ? 'region-option-icon' : '',
    ]"
    :disabled="disabled"
    :title="title ?? label"
    :aria-label="label"
    :aria-pressed="active"
    @click="$emit('select')"
  >
    <span class="region-option-content" aria-hidden="true">
      <span
        v-for="(part, index) in parts"
        :key="`${part.region ?? ''}:${part.suffix ?? ''}:${index}`"
        class="region-option-part"
      >
        <RegionLabel v-if="part.region" :flag="flags" :region="part.region" />
        <span v-if="part.suffix" class="whitespace-nowrap">{{
          part.suffix
        }}</span>
      </span>
    </span>
  </button>
</template>

<style scoped>
.region-option {
  position: relative;
  display: flex;
  flex: none;
  align-items: center;
  justify-content: center;
  border: 1px solid var(--c-rule);
  border-radius: 4px;
  background: var(--c-paper-sunk);
  color: var(--c-ink-soft);
  line-height: 1;
  transition:
    border-color 150ms ease,
    background-color 150ms ease,
    color 150ms ease;
}

.region-option-default {
  min-width: 1.75rem;
  height: 1.75rem;
  padding-inline: 0.5rem;
  font-size: 0.75rem;
}

.region-option-compact {
  min-width: 1.375rem;
  height: 1.375rem;
  padding-inline: 0.375rem;
  border-radius: 6px;
  font-size: 0.6875rem;
}

.region-option-icon {
  padding-inline: 0;
}

.region-option-content,
.region-option-part {
  display: inline-flex;
  align-items: center;
}

.region-option-content {
  gap: 0.25rem;
}

.region-option-part {
  gap: 0.375rem;
}

/* Selected takes soft ink, far from any gray the resting range reaches */
.region-option-active {
  border-color: var(--c-ink-soft);
  background: var(--c-paper);
  color: var(--c-ink);
}

/* Hover keeps a pale edge so it never reads as selected. Touch browsers leave
   :hover on the last tap, so only real pointers get it. */
@media (hover: hover) {
  .region-option-resting:hover:not(:disabled) {
    border-color: color-mix(in srgb, var(--c-ink-mute) 45%, var(--c-rule));
    color: var(--c-ink);
  }

  .region-option-active:hover:not(:disabled) {
    border-color: var(--c-ink);
  }
}

.region-option-resting :deep(.region-flag) {
  filter: saturate(0.7);
  opacity: 0.68;
}

.region-option-active :deep(.region-flag) {
  filter: none;
  opacity: 1;
}

.region-option-compact :deep(.region-flag) {
  width: 1.15em;
  height: 1.15em;
}

@media (pointer: coarse) {
  .region-option-default {
    min-width: 2.25rem;
    height: 2.25rem;
  }

  .region-option-compact {
    min-width: 2rem;
    height: 2rem;
  }
}

.region-option:disabled {
  cursor: not-allowed;
  opacity: 0.45;
}
</style>
