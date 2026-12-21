import { isObjectLike } from "es-toolkit/compat"

/** Objects, including arrays and class instances. Excludes null and callable values. */
export function isDataObject(value: unknown): value is object {
  return isObjectLike(value)
}
