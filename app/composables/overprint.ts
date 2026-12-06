import {
  useIntervalFn,
  usePreferredReducedMotion,
  useTimeoutFn,
} from '@vueuse/core'
import {
  computed,
  readonly,
  ref,
  toValue,
  watch,
  type MaybeRefOrGetter,
  type Ref,
} from 'vue'
import {
  overprintColor,
  overprintCommonGroups,
  overprintOpacity,
} from '#shared/overprint.ts'
import type { CharRow, Column } from '#shared/types.ts'

/** How long each form stays lit while the pointer rests on a stack. */
const LIT_MS = 720

/** Delay before the walk starts, so a pointer passing over rows stays quiet. */
const GRACE_MS = 240

/** Maximum scrub spread relative to the stack width; past 1 the plates clear. */
const SCRUB_SPAN = 1.3

/** Past this much travel the press was a drag, and was not a click. */
const DRAG_SLOP = 4

export interface OverprintCycle {
  /** The pointer is resting on the stack, which fans its layers apart. */
  hovering: Readonly<Ref<boolean>>
  /** The group currently lit, or undefined while the stack is at rest. */
  lit: Readonly<Ref<number | undefined>>
  /** A hand is holding the layers out of register. */
  scrubbing: Readonly<Ref<boolean>>
  /** Layer spacing while scrubbed; undefined hands it back to the stylesheet. */
  fan: Readonly<Ref<string | undefined>>
  /** The last press traveled far enough to be a drag rather than a click. */
  dragged: Readonly<Ref<boolean>>
  /** Spread onto the stack element with `v-on`. */
  on: Record<string, (event: PointerEvent) => void>
}

export interface OverprintOptions {
  enabled?: MaybeRefOrGetter<boolean>
  /** Let a press-and-drag pull the layers apart; off on row thumbnails. */
  scrub?: MaybeRefOrGetter<boolean>
}

/**
 * Hovering a stack fans its layers and walks through the forms one at a time;
 * dragging pulls them out of register. Touch gets only the drag, since a tap
 * would leave the walk running with no way to stop it.
 */
export function useOverprintCycle(
  groups: MaybeRefOrGetter<readonly number[]>,
  options: OverprintOptions = {},
): OverprintCycle {
  const { enabled = true, scrub = false } = options
  const motion = usePreferredReducedMotion()
  const hovering = ref(false)
  const step = ref<number>()

  const scrubbing = ref(false)
  const dragged = ref(false)
  const reach = ref(0)
  let origin = 0
  let limit = 0

  const active = computed(() => toValue(enabled) && toValue(groups).length > 1)

  const { pause, resume } = useIntervalFn(
    () => {
      const count = toValue(groups).length
      if (count) step.value = ((step.value ?? -1) + 1) % count
    },
    LIT_MS,
    { immediate: false },
  )

  const { start: openGrace, stop: cancelGrace } = useTimeoutFn(
    () => {
      step.value = 0
      // A reader who has asked for less motion still gets the fan and the
      // first form; what they are spared is the loop that keeps changing it.
      if (motion.value !== 'reduce') resume()
    },
    GRACE_MS,
    { immediate: false },
  )

  /** Stop walking the forms, whether or not the pointer is still on the stack. */
  function stopWalking() {
    cancelGrace()
    pause()
    step.value = undefined
  }

  function rest() {
    stopWalking()
    hovering.value = false
  }

  function enter(event: PointerEvent) {
    if (event.pointerType === 'touch' || !toValue(enabled)) return
    hovering.value = true
    if (active.value) openGrace()
  }

  /** Gaps between layers, which is what a drag is shared out across. */
  const gaps = () => Math.max(1, toValue(groups).length - 1)

  function down(event: PointerEvent) {
    if (!toValue(scrub) || !active.value || event.button !== 0) return
    const stack = event.currentTarget as Element
    origin = event.clientX
    limit = (stack.getBoundingClientRect().width * SCRUB_SPAN) / gaps()
    reach.value = 0
    dragged.value = false
    scrubbing.value = true
    // The layers are already side by side; nothing needs lighting
    stopWalking()
    stack.setPointerCapture(event.pointerId)
  }

  function drag(event: PointerEvent) {
    if (!scrubbing.value) return
    // No button held: the release happened where the page never saw it.
    if (!event.buttons) return release(event)
    const travel = event.clientX - origin
    if (Math.abs(travel) > DRAG_SLOP) dragged.value = true
    // Each gap takes an equal share, so the outermost pair tracks the hand
    reach.value = Math.max(-limit, Math.min(limit, travel / gaps()))
  }

  function release(event: PointerEvent) {
    if (!scrubbing.value) return
    scrubbing.value = false
    reach.value = 0
    const target = event.currentTarget as Element
    if (target.hasPointerCapture?.(event.pointerId))
      target.releasePointerCapture(event.pointerId)
  }

  /** A stack whose contents change under the pointer starts its walk again. */
  watch(
    () => toValue(groups).length,
    () => {
      if (step.value !== undefined) step.value = 0
    },
  )

  watch(active, (on) => {
    if (!on) stopWalking()
  })

  const lit = computed(() => {
    const list = toValue(groups)
    return step.value === undefined ? undefined : list[step.value % list.length]
  })

  /** Only while a hand is on it; the stylesheet owns every other resting place. */
  const fan = computed(() =>
    scrubbing.value ? `${reach.value.toFixed(2)}px` : undefined,
  )

  return {
    hovering: readonly(hovering),
    lit,
    scrubbing: readonly(scrubbing),
    fan,
    dragged: readonly(dragged),
    on: {
      pointerenter: enter,
      pointerleave: rest,
      pointerdown: down,
      pointermove: drag,
      pointerup: release,
      // Losing the pointer ends the scrub, whatever took it away.
      lostpointercapture: release,
      pointercancel: (event) => {
        release(event)
        rest()
      },
    },
  }
}

export interface OverprintPlatesOptions {
  row: MaybeRefOrGetter<CharRow>
  /** Columns the glyph groups are numbered over. */
  columns: MaybeRefOrGetter<readonly Column[]>
  /** Columns actually drawn, when narrower than `columns`. */
  drawn?: MaybeRefOrGetter<readonly Column[]>
  /** The distinct groups drawn, one plate each. */
  groups: MaybeRefOrGetter<readonly number[]>
  /** Regions whose listed forms are favored while the stack is at rest. */
  commonRegions: MaybeRefOrGetter<readonly string[]>
  resting: MaybeRefOrGetter<boolean>
}

/** Ink, opacity and emphasis for the plates of one stack. */
export function useOverprintPlates(options: OverprintPlatesOptions) {
  const {
    row,
    columns,
    drawn = columns,
    groups,
    commonRegions,
    resting,
  } = options
  // A uniform character has nothing to tell apart and stays in plain ink
  const uniform = computed(() => toValue(groups).length === 1)

  const opacity = computed(() =>
    uniform.value ? 1 : overprintOpacity(toValue(row), toValue(drawn)),
  )
  const colorOf = (group: number) =>
    uniform.value ? 'var(--c-ink)' : overprintColor(group)

  const commonGroups = computed(() => {
    if (!toValue(resting)) return new Set<number>()
    const common = overprintCommonGroups(
      toValue(row),
      toValue(columns),
      toValue(commonRegions),
    )
    return new Set(toValue(groups).filter((group) => common.has(group)))
  })

  return { opacity, colorOf, commonGroups }
}
