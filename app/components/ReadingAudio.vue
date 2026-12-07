<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue'
import { useT } from '~/composables/i18n.ts'

/** A Jyutping syllable with a clip under /audio/yue/. */
const props = defineProps<{ reading: string }>()
const { t } = useT()
const state = ref<'idle' | 'loading' | 'playing' | 'failed'>('idle')
let audio: HTMLAudioElement | undefined
let timer: ReturnType<typeof setTimeout> | undefined

function settle(next: typeof state.value) {
  clearTimeout(timer)
  state.value = next
  // A failure shows briefly, then the button is ready for a retry
  if (next === 'failed') timer = setTimeout(() => (state.value = 'idle'), 2000)
}

function fail() {
  // An element whose load failed stays failed; the next tap starts afresh
  audio = undefined
  settle(state.value === 'loading' ? 'failed' : 'idle')
}

// Created and started inside the tap, as iOS only lets a gesture start sound;
// the clip downloads on first use
function play() {
  if (state.value === 'loading') return
  if (!audio) {
    audio = new Audio(`/audio/yue/${props.reading}.mp3`)
    audio.addEventListener('playing', () => settle('playing'))
    for (const type of ['pause', 'ended', 'abort'])
      audio.addEventListener(type, () => settle('idle'))
    audio.addEventListener('error', fail)
  }
  if (audio.readyState < HTMLMediaElement.HAVE_FUTURE_DATA) {
    settle('loading')
    // A stalled download would otherwise spin forever
    timer = setTimeout(() => audio?.pause(), 15_000)
  }
  audio.currentTime = 0
  audio.play().catch(() => {
    if (state.value === 'loading') settle('idle')
  })
}

onBeforeUnmount(() => {
  clearTimeout(timer)
  audio?.pause()
})

const ICONS = {
  idle: 'i-ri-volume-down-line',
  loading: 'i-ri-loader-4-line motion-safe:animate-spin',
  playing: 'i-ri-volume-up-fill',
  failed: 'i-ri-volume-mute-line',
}
</script>

<template>
  <button
    type="button"
    class="reading-audio focus-ring relative ml-0.5 icon-btn -my-1"
    :class="{ 'text-ink': state === 'playing' }"
    :aria-label="t('char.playCantonese', { reading })"
    :aria-busy="state === 'loading'"
    :title="t('char.playCantonese', { reading })"
    @click="play"
  >
    <!-- The icon's shape, not just its color, shows the clip's state -->
    <span :class="ICONS[state]" class="block text-base" aria-hidden="true" />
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
