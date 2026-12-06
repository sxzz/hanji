import { nextTick } from 'vue'
import { navigateTo, useState } from '#app'

export const charPath = (key: string) => `/char/${encodeURIComponent(key)}`

export type MorphSource = 'row' | 'hero'

export interface Morphing {
  key: string
  /** The hero and a row may show the same key; only one may hold the name. */
  from: MorphSource
}

/** The character being opened, whose stack morphs into the detail page. */
export function useMorphingKey() {
  return useState<Morphing | null>('morphing', () => null)
}

/** A view-transition-name has to be a valid CSS identifier. */
export const morphName = (key: string) =>
  `char-${key.codePointAt(0)!.toString(16)}`

/** A click the browser handles itself: a new tab or window, or another button. */
export const opensElsewhere = (event: MouseEvent) =>
  event.metaKey ||
  event.ctrlKey ||
  event.shiftKey ||
  event.altKey ||
  event.button !== 0

export function useMorphTo() {
  const morphing = useMorphingKey()
  return async function morphTo(key: string, from: MorphSource) {
    morphing.value = { key, from }
    // The name must be rendered before the outgoing snapshot is taken
    await nextTick()
    await navigateTo(charPath(key))
  }
}
