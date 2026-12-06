/** The U+ notation for a character's first code point, e.g. U+570B. */
export const formatCodePoint = (char: string): string =>
  `U+${char.codePointAt(0)!.toString(16).toUpperCase()}`
