import { isObjectLike } from "es-toolkit/compat"

/** Objects, including arrays and class instances. Excludes null and callable values. */
export function isDataObject(value: unknown): value is object {
  return isObjectLike(value)
}

// Wire objects may omit optional properties. Absent keys read as undefined.
export type JsonFields = { [key: string]: JsonValue | undefined }

export type JsonValue = string | number | boolean | null | readonly (JsonValue | undefined)[] | JsonFields

/** Keep validation at the entry point and return only the type proved by the guard. */
export function parseGuarded<Input, Output extends Input>(guard: (value: Input) => value is Output, message: string) {
  return (value: Input): Output => {
    if (!guard(value)) {
      throw new TypeError(message)
    }

    return value
  }
}

/** Decode untrusted input before handing it to a domain parser. */
export function withCheckedInput<Input, Checked extends Input, Result>(
  check: (value: Input) => asserts value is Checked,
  parse: (value: Checked) => Result
) {
  return (value: Input): Result => {
    check(value)

    return parse(value)
  }
}
