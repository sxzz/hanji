import { ref, type Ref } from 'vue'

export interface ListPlace {
  fullPath: string
  scrollY: number
}

/** Where the reader left the list. A plain ref because router.options.ts reads it. */
export const listPlace: Ref<ListPlace | null> = ref(null)
