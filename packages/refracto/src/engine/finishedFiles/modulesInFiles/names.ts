/*
 * webpack and Rspack name each module by its path, and each file by an ID. This is how they write both.
 */

const FILE_ID = /"[^"\n]*"|\d\w*/g

/** `\"`, or a letter by its number, as in `\xfc`, `\u00fc`, and `\u{fc}`. */
const ESCAPE = /\\(?:x([\da-fA-F]{2})|u([\da-fA-F]{4})|u\{([\da-fA-F]{1,5})\}|(.))/g

export const QUOTES = [`"`, "'", "`"]

export const nameModule = (id: string) => `module ${id}`

export function readFileIds(list: string): string[] {
  return [...list.matchAll(FILE_ID)].map(([id]) => readFileId(id))
}

/** Reads `"card"`, `card`, `1000`, or `1e3`, which is a shorter way to write the same number. */
export function readFileId(id: string): string {
  if (id.startsWith('"')) {
    return id.slice(1, -1)
  }

  return /^\d/.test(id) ? String(Number(id)) : id
}

export function removeEscapes(quoted: string): string {
  return quoted.replaceAll(ESCAPE, (_escape, short?: string, long?: string, any?: string, character?: string) => {
    const number = short ?? long ?? any

    return number === undefined ? character! : String.fromCodePoint(Number.parseInt(number, 16))
  })
}
