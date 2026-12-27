export const CODE_LENGTH = 6

export interface CodeEdit {
  code: string
  /** The box that comes next. */
  next: number
}

/** Puts digits into the boxes from the given one on. Someone can type them one by one, or paste the whole code. */
export function enterDigits(code: string, index: number, text: string): CodeEdit {
  const digits = text.replaceAll(/\D/g, "").slice(0, CODE_LENGTH)
  const start = Math.min(index, code.length)

  // A whole code replaces whatever is there, no matter which box it is pasted into.
  const entered =
    digits.length === CODE_LENGTH ? digits : code.slice(0, start) + digits + code.slice(start + digits.length)

  return { code: entered.slice(0, CODE_LENGTH), next: Math.min(start + digits.length, CODE_LENGTH - 1) }
}

/** What someone typed into a box, without the digit that was there before. */
export function readTyped(value: string, before: string): string {
  return value.length === 2 ? value.replace(before, "") : value
}

/** Removes the digit in a box, or the one before it when the box is empty. */
export function removeDigit(code: string, index: number): CodeEdit {
  const removed = index < code.length ? index : index - 1

  return removed < 0 ? { code, next: 0 } : { code: code.slice(0, removed) + code.slice(removed + 1), next: removed }
}
