<script setup vapor lang="ts">
import { useT } from '~/composables/i18n.ts'
import { useStyle } from '~/composables/style.ts'
import { FACE_MARKS, FACE_VIEW_BOX } from '~/generated/face-marks.ts'
import { STYLES } from '#shared/types.ts'

const { t } = useT()
const style = useStyle()

const toggle = () => {
  style.value = style.value === 'sans' ? 'serif' : 'sans'
}

// Each label is drawn in the face it names, so both outlines are inlined
const markOf = (option: string) => FACE_MARKS[option]![t(`style.${option}`)]
</script>

<template>
  <!-- The active half is styled from root data-style, which survives prerendering -->
  <button
    type="button"
    class="focus-ring h-8 flex items-center rounded px-1"
    :title="t('style.label')"
    :aria-label="t('style.label')"
    @click="toggle"
  >
    <template v-for="(option, index) in STYLES" :key="option">
      <span v-if="index" class="px-0.5 text-$c-ink-mute" aria-hidden="true"
        >/</span
      >
      <span class="style-option" :data-option="option">
        <svg
          :viewBox="FACE_VIEW_BOX"
          class="block h-[1em] w-[1em] fill-current"
          role="img"
          :aria-label="t(`style.${option}Full`)"
        >
          <path :d="markOf(option)" />
        </svg>
      </span>
    </template>
  </button>
</template>
