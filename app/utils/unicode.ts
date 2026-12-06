/** Whether a number can be represented as a Unicode scalar value. */
export const isUnicodeScalarValue = (codePoint: number): boolean =>
  Number.isInteger(codePoint) &&
  codePoint >= 0 &&
  codePoint <= 0x10ffff &&
  (codePoint < 0xd800 || codePoint > 0xdfff)

const HAN = /\p{Script=Han}/u

/** The first Han character in typed or pasted text, by code point. */
export const firstHan = (text: string): string | undefined =>
  [...text].find((char) => HAN.test(char))
