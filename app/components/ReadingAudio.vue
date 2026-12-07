<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue'
import { useT } from '~/composables/i18n.ts'

/** A Jyutping syllable with a clip under /audio/yue/. */
const props = defineProps<{ reading: string }>()
const { t } = useT()
const playing = ref(false)
let audio: HTMLAudioElement | undefined

// Created and started inside the tap, as iOS only lets a gesture start sound;
// the clip downloads on first use
function play() {
  if (!audio) {
    audio = new Audio(`/audio/yue/${props.reading}.mp3`)
    audio.addEventListener('playing', () => (playing.value = true))
    for (const type of ['pause', 'ended', 'error'])
      audio.addEventListener(type, () => (playing.value = false))
  }
  audio.currentTime = 0
  audio.play().catch(() => (playing.value = false))
}

onBeforeUnmount(() => audio?.pause())
</script>

<template>
  <button
    type="button"
    class="reading-audio focus-ring relative ml-0.5 icon-btn -my-1"
    :class="{ 'text-ink': playing }"
    :aria-label="t('char.playCantonese', { reading })"
    :title="t('char.playCantonese', { reading })"
    @click="play"
  >
    <!-- The icon's shape, not just its color, shows that a clip is playing -->
    <span
      :class="playing ? 'i-ri-volume-up-fill' : 'i-ri-volume-down-line'"
      class="block text-base"
      aria-hidden="true"
    />
  </button>
</template>

<style scoped>
/* The 32px button keeps the reading row's height; on touch its hit area
   grows to 44px past the row's padding */
@media (pointer: coarse) {
  .reading-audio::after {
    position: absolute;
    inset: -6px;
    content: '';
  }
}
</style>
