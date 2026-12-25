/**
 * Small boundary helper for values that must be ordinary objects containing
 * only enumerable data properties. It deliberately does not clone or invoke
 * accessors: callers decide which fields are allowed and how to interpret the
 * values after this structural check succeeds.
 */

import { isString } from "es-toolkit"
import type { JsonFields, JsonValue } from "./input.js"
import { isDataObject } from "./input.js"

export type StrictDataObject = JsonFields

function assertDataObject<Input>(
  value: Input,
  description: string,
  nonStringKeyMessage = `${description} must use string keys`
): asserts value is Input & StrictDataObject {
  if (
    !isDataObject(value) ||
    value === null ||
    Array.isArray(value) ||
    Object.getPrototypeOf(value) !== Object.prototype
  ) {
    throw new TypeError(`${description} must be a plain object`)
  }

  for (const key of Reflect.ownKeys(value)) {
    if (!isString(key)) {
      throw new TypeError(nonStringKeyMessage)
    }

    const descriptor = Object.getOwnPropertyDescriptor(value, key)

    if (descriptor === undefined || !descriptor.enumerable || !("value" in descriptor)) {
      throw new TypeError(`${description} properties must be enumerable data values`)
    }
  }
}

export function strictDataObject(
  value: JsonValue | undefined,
  description: string,
  nonStringKeyMessage?: string
): StrictDataObject {
  assertDataObject(value, description, nonStringKeyMessage)

  return value
}

export function strictExactDataObject(
  value: JsonValue | undefined,
  keys: readonly string[],
  description: string
): StrictDataObject {
  const object = strictDataObject(value, description)
  const actualKeys = Reflect.ownKeys(object)

  if (
    actualKeys.length !== keys.length ||
    actualKeys.some((key) => !isString(key) || !keys.includes(key)) ||
    keys.some((key) => !Object.hasOwn(object, key))
  ) {
    throw new TypeError(`${description} has missing or unrecognized fields`)
  }

  return object
}
