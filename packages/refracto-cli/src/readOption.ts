import { CommandError } from "@better-apps/refracto/commandError"
import type { RunPart } from "@better-apps/refracto/engine/runParts"

/** Reads the number that someone typed for an option, or returns nothing when they left the option out. */
export function readCount(option: string, value: string | undefined, most = Infinity): number | undefined {
  if (value === undefined) {
    return undefined
  }

  const count = Number(value)

  if (count > most) {
    throw new CommandError(`--${option} can't be more than ${most}.`, { code: "invalidOption" })
  }

  if (!Number.isInteger(count) || count < 1) {
    throw new CommandError(`--${option} needs a whole number above 0, not ${value}.`, { code: "invalidOption" })
  }

  return count
}

/** Reads a share of a picture, such as `0.1` or `0.1%`. */
export function readPercent(option: string, value: string | undefined): number | undefined {
  if (value === undefined) {
    return undefined
  }

  const text = value.replace(/%$/, "")
  const percent = Number(text)

  if (text.trim() === "" || !(percent >= 0 && percent <= 100)) {
    throw new CommandError(`--${option} needs a number from 0 to 100, not ${value}.`, { code: "invalidOption" })
  }

  return percent
}

/** Reads one of a few words. */
export function readChoice<const Choice extends string>(
  option: string,
  value: string | undefined,
  choices: readonly Choice[]
): Choice | undefined {
  const choice = choices.find((name) => name === value)

  if (value !== undefined && choice === undefined) {
    throw new CommandError(`--${option} takes one of these: ${choices.join(", ")}.`, { code: "invalidOption" })
  }

  return choice
}

export function readPart(value: string | undefined): RunPart | undefined {
  if (value === undefined) {
    return undefined
  }

  const [, index, count] = /^(\d+)\/(\d+)$/.exec(value)?.map(Number) ?? []

  if (!index || !count || index > count) {
    throw new CommandError("--part needs the part's number and how many there are, such as 2/4.", {
      code: "invalidOption"
    })
  }

  return { index, count }
}
