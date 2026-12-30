import { isString } from "es-toolkit"

/** The place for a value in an object or a list. A number needs no more. */
export const VALUE_BYTES = 8
const STRING_BYTES = 24

/** What an object or a list needs without its values. */
export const OBJECT_BYTES = 48

/** What a name needs, once for all objects with the same names. */
const NAME_BYTES = 100

const NEEDS_TWO_BYTES = /[\u0100-\uFFFF]/

export type EstimateMemory = <Value>(value: Value) => number

/**
 * Returns a function that says about how much memory one value after another needs, when they come from a JSON file. The
 * length of the file doesn't tell: a list of four small numbers has 9 characters, and needs 88 bytes.
 */
export function createEstimate(): EstimateMemory {
  const known = new Set<string>()

  return function estimate(value) {
    if (isString(value)) {
      return VALUE_BYTES + STRING_BYTES + value.length * (NEEDS_TWO_BYTES.test(value) ? 2 : 1)
    }

    if (!(value instanceof Object)) {
      return VALUE_BYTES
    }

    let bytes = VALUE_BYTES + OBJECT_BYTES

    if (!Array.isArray(value)) {
      const names = Object.keys(value)
      const id = names.join()

      if (!known.has(id)) {
        known.add(id)
        bytes += names.length * NAME_BYTES + id.length
      }
    }

    for (const one of Object.values(value)) {
      bytes += estimate(one)
    }

    return bytes
  }
}
