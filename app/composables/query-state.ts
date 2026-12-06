import { useRouteQuery } from '@vueuse/router'
import { toValue, type MaybeRefOrGetter, type Ref } from 'vue'

/**
 * Stores the serialized string so VueUse's default check works for tuples
 * too, keeping e.g. `?st=1-36` out of the URL until it is touched.
 */
export interface QueryCodec<T> {
  /** Throws on a value it cannot read, which falls back to the default. */
  parse: (raw: string) => T
  serialize: (value: T) => string
}

export function useQueryState<T>(
  name: string,
  defaultValue: MaybeRefOrGetter<T>,
  { parse, serialize }: QueryCodec<T>,
): Ref<T> {
  const fallback = () => serialize(toValue(defaultValue))

  return useRouteQuery<string, T>(name, fallback, {
    transform: {
      get: (raw) => {
        if (typeof raw !== 'string' || raw === '') return toValue(defaultValue)
        try {
          return parse(raw)
        } catch {
          return toValue(defaultValue)
        }
      },
      set: (value) => serialize(value),
    },
  })
}

export const asText: QueryCodec<string> = {
  parse: (raw) => raw,
  serialize: (value) => value,
}

export const asList: QueryCodec<string[]> = {
  parse: (raw: string) => raw.split(',').filter(Boolean),
  serialize: (value: string[]) => value.toSorted().join(','),
}

export function asOneOf<T extends string>(
  options: readonly T[],
): QueryCodec<T> {
  return {
    parse: (raw: string): T => {
      if (!(options as readonly string[]).includes(raw))
        throw new Error(`unknown ${raw}`)
      return raw as T
    },
    serialize: (value: T) => value,
  }
}

export const asRange: QueryCodec<[number, number]> = {
  parse: (raw) => {
    const [loRaw, hiRaw, extra] = raw.split('-', 3)
    if (!loRaw?.trim() || !hiRaw?.trim() || extra !== undefined)
      throw new Error('bad range')

    const lo = Number(loRaw)
    const hi = Number(hiRaw)
    if (!Number.isFinite(lo) || !Number.isFinite(hi) || lo > hi)
      throw new Error('bad range')

    return [lo, hi]
  },
  serialize: ([lo, hi]) => `${lo}-${hi}`,
}
