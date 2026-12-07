import { leaveScrollToBrowser, swipesBack } from '~/utils/scroll-restoration.ts'
import { defineNuxtPlugin, useRouter } from '#app'

export default defineNuxtPlugin({
  name: 'hanji-scroll-restoration',
  setup() {
    // Elsewhere the router's manual restoration stays as it is
    if (swipesBack(navigator.userAgent, navigator.maxTouchPoints))
      leaveScrollToBrowser(useRouter())
  },
})
