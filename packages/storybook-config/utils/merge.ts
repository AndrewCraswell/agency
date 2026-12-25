/**
 * Deep-merges configuration objects so consumer config is *combined* with the
 * base rather than replacing it:
 * - Arrays are concatenated (base entries first, then the consumer's).
 * - Plain objects are merged recursively, key by key.
 * - Everything else (strings, numbers, RegExp, functions, ...) is overridden.
 */
import { merge, mergeWith } from "es-toolkit"

export function deepMerge<Base extends object, Override extends object>(base: Base, override: Override) {
  return mergeWith(merge({}, base), override, (current, next) =>
    Array.isArray(current) && Array.isArray(next) ? [...current, ...next] : undefined
  )
}
