import { isObjectLike } from "es-toolkit/compat"

/** Objects, including arrays and class instances. Excludes null and callable values. */
export function isDataObject(value: unknown): value is object {
  return isObjectLike(value)
}

// Wire objects may omit optional properties. Absent keys read as undefined.
export type JsonFields = { [key: string]: JsonValue | undefined }
export type JsonValue = string | number | boolean | null | readonly (JsonValue | undefined)[] | JsonFields
