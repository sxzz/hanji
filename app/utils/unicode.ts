const HAN = /\p{Script=Han}/u

/** The first Han character in typed or pasted text, by code point. */
export const firstHan = (text: string): string | undefined =>
  [...text].find((char) => HAN.test(char))
