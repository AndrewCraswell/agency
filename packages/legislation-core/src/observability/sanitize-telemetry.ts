import type { JsonValue } from "@repo/legislation-core/input"
import { isDataObject } from "@repo/legislation-core/input"
import { isBoolean, isNumber } from "es-toolkit"
import { isString } from "es-toolkit"

export function sanitizeTelemetry<Input>(value: Input, key = "") {
  const visited = new WeakSet<object>()

  function visit<Value>(input: Value, field: string, depth: number): JsonValue | undefined {
    if (
      /token|secret|password|api[-_]?key|authorization|cookie|^headers$|^(billText|text|body|quote|sections|documents|responseBody)$/i.test(
        field
      )
    ) {
      return "[REDACTED]"
    }

    if (depth > 8) {
      return "[TRUNCATED]"
    }

    if (isString(input)) {
      const redacted = input
        .replaceAll(/\b(?:Bearer|Basic)\s+[^\s]+/gi, "[REDACTED]")
        .replaceAll(/\b(?:sk-or-v1-|sk-lf-)[a-z0-9-]+/gi, "[REDACTED]")
        .replaceAll(/https?:\/\/[^\s"<>]+/gi, (candidate) => {
          try {
            const url = new URL(candidate)
            url.username = ""
            url.password = ""

            for (const parameter of url.searchParams.keys()) {
              if (/token|secret|password|key|signature|^sig$/i.test(parameter)) {
                url.searchParams.set(parameter, "[REDACTED]")
              }
            }

            return url.toString()
          } catch {
            return "[INVALID URL]"
          }
        })

      return redacted.length > 2000 ? `${redacted.slice(0, 2000)}[TRUNCATED]` : redacted
    }

    if (!isDataObject(input)) {
      if (input === undefined) {
        return undefined
      }

      return isBoolean(input) || isNumber(input) ? input : null
    }

    if (visited.has(input)) {
      return "[CIRCULAR]"
    }

    visited.add(input)

    if (input instanceof Error) {
      return visit(
        { name: input.name, message: input.message, stack: input.stack, cause: input.cause },
        field,
        depth + 1
      )
    }

    if (Array.isArray(input)) {
      return input.slice(0, 100).map((item) => visit(item, "", depth + 1))
    }

    return Object.fromEntries(
      Object.entries(input)
        .slice(0, 100)
        .map(([childKey, child]) => [childKey, visit(child, childKey, depth + 1)])
    )
  }

  return visit(value, key, 0)
}
