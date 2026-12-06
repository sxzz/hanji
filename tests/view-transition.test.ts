import { describe, expect, it } from 'vitest'
import middleware from '../app/middleware/view-transition.global.ts'
import type { RouteLocationNormalized } from 'vue-router'

function transition(from: string, to: string) {
  const meta: Record<string, unknown> = {}
  middleware(
    { path: to, meta } as RouteLocationNormalized,
    { path: from } as RouteLocationNormalized,
  )
  return meta.viewTransition
}

describe('route view transitions', () => {
  it.each([
    ['/', '/char/返'],
    ['/char/返', '/'],
    ['/char/%E8%BF%94', '/'],
  ])('enables %s -> %s', (from, to) => {
    expect(transition(from, to)).toBe(true)
  })

  it.each([
    ['/', '/about'],
    ['/about', '/'],
    ['/about', '/char/返'],
    ['/char/返', '/about'],
    ['/char/返', '/char/後'],
    ['/', '/'],
  ])('disables %s -> %s', (from, to) => {
    expect(transition(from, to)).toBe(false)
  })
})
