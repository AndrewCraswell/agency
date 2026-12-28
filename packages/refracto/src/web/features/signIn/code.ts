import { CODE_LETTERS, TERMINAL_CODE_LENGTH } from "../../../review/terminalSignIn.ts"

/** What a code consists of. */
export interface CodeKind {
  length: number
  /** What one box takes, such as "Digit". */
  unit: string
  inputMode: "numeric" | "text"
  /** Leaves out what can't be in a code, such as spaces from the clipboard. */
  clean: (text: string) => string
}

/** The code that arrives in an email. */
export const EMAIL_CODE: CodeKind = {
  length: 6,
  unit: "Digit",
  inputMode: "numeric",
  clean: (text) => text.replaceAll(/\D/g, "")
}

/** The code that a terminal shows. */
export const TERMINAL_CODE: CodeKind = {
  length: TERMINAL_CODE_LENGTH,
  unit: "Letter",
  inputMode: "text",
  clean: (text) => Array.from(text.toUpperCase(), (letter) => (CODE_LETTERS.includes(letter) ? letter : "")).join("")
}

export interface CodeEdit {
  code: string
  /** The box that comes next. */
  next: number
}

/** Fills the boxes from the given one on. Someone can type into them one by one, or paste the whole code. */
export function enterText({ length, clean }: CodeKind, code: string, index: number, text: string): CodeEdit {
  const added = clean(text).slice(0, length)
  const start = Math.min(index, code.length)

  // A whole code replaces whatever is there, no matter which box it is pasted into.
  const entered = added.length === length ? added : code.slice(0, start) + added + code.slice(start + added.length)

  return { code: entered.slice(0, length), next: Math.min(start + added.length, length - 1) }
}

/** What someone typed into a box, without what was there before. */
export function readTyped(value: string, before: string): string {
  return value.length === 2 ? value.replace(before, "") : value
}

/** Empties a box, or the one before it when the box is empty. */
export function removeFrom(code: string, index: number): CodeEdit {
  const removed = index < code.length ? index : index - 1

  return removed < 0 ? { code, next: 0 } : { code: code.slice(0, removed) + code.slice(removed + 1), next: removed }
}
