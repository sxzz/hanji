import { describe, expect, it } from 'vitest'
import { firstHan, isUnicodeScalarValue } from '../app/utils/unicode.ts'
import { formatCodePoint } from '#shared/unicode.ts'

describe('Unicode scalar values', () => {
  it.each([0, 0xd7ff, 0xe000, 0x10ffff])('accepts U+%s', (codePoint) => {
    expect(isUnicodeScalarValue(codePoint)).toBe(true)
  })

  it.each([-1, 0xd800, 0xdfff, 0x110000, 0xffffff])(
    'rejects 0x%s',
    (codePoint) => {
      expect(isUnicodeScalarValue(codePoint)).toBe(false)
    },
  )
})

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
