import { CommandError } from "@better-apps/refracto/commandError"
import type { RunPart } from "@better-apps/refracto/engine/runParts"

/** Reads the number that someone typed for an option, or returns nothing when they left the option out. */
export function readCount(option: string, value: string | undefined): number | undefined {
  if (value === undefined) {
    return undefined
  }

  const count = Number(value)

  if (!Number.isInteger(count) || count < 1) {
    throw new CommandError(`--${option} needs a whole number above 0, not ${value}.`, { code: "invalidOption" })
  }

  return count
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
