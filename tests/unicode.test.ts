import { describe, expect, it } from 'vitest'
import { firstHan } from '../app/utils/unicode.ts'
import { formatCodePoint } from '#shared/unicode.ts'

describe('first Han character', () => {
  it.each([
    ['国', '国'],
    ['國家', '國'],
    ['  中文\n', '中'],
    ['abc 字 def', '字'],
    ['𠀀𠀁', '𠀀'],
    ['かな', undefined],
    ['zhong', undefined],
    ['', undefined],
  ])('reads %j as %s', (text, char) => {
    expect(firstHan(text)).toBe(char)
  })
})

describe('code point notation', () => {
  it.each([
    ['国', 'U+56FD'],
    ['a', 'U+61'],
    ['𠀀', 'U+20000'],
  ])('writes %s as %s', (char, notation) => {
    expect(formatCodePoint(char)).toBe(notation)
  })
})
