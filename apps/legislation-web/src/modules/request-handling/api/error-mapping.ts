import { LegislationError } from "@repo/legislation-core/domain/errors"
import { isDataObject } from "@repo/legislation-core/input"
import { isString } from "es-toolkit"
import { CanonicalProjectionError } from "./canonical-projection"

// SQLSTATE 53100/53200 cover bounded production resource exhaustion (including
// Railway shared-memory pressure); 42xxx syntax/schema failures remain 500.
const transientDatabaseErrorCodes = new Set([
  "08000",
  "08001",
  "08003",
  "08004",
  "08006",
  "08007",
  "08P01",
  "53300",
  "53100",
  "53200",
  "57014",
  "57P01",
  "57P02",
  "57P03",
  "ECONNABORTED",
  "ECONNREFUSED",
  "ECONNRESET",
  "ETIMEDOUT",
  "EPIPE"
])

const transientDatabaseErrorMessages = new Set(["Connection terminated unexpectedly"])

/** Maps known boundary failures without hiding deterministic application errors. */
export function toPublicApiError(cause: unknown) {
  if (cause instanceof LegislationError) {
    return cause
  }

  if (cause instanceof CanonicalProjectionError) {
    return new LegislationError(
      "unprocessable",
      "The record cannot be returned because its canonical provenance is incomplete",
      { cause: cause }
    )
  }

  if (isTransientDatabaseError(cause)) {
    return new LegislationError("dependency_unavailable", "Database is temporarily unavailable", { cause: cause })
  }

  return cause
}

function isTransientDatabaseError(cause: unknown): boolean {
  const seen = new Set<object>()
  let current: unknown = cause

  for (let depth = 0; depth < 4; depth += 1) {
    if (!isDataObject(current)) {
      return false
    }

    if (seen.has(current)) {
      return false
    }

    seen.add(current)
    const code = "code" in current ? current.code : undefined

    if (isString(code) && transientDatabaseErrorCodes.has(code.toUpperCase())) {
      return true
    }

    const message = "message" in current ? current.message : undefined

    if (isString(message) && transientDatabaseErrorMessages.has(message)) {
      return true
    }

    current = "cause" in current ? current.cause : undefined
  }

  return false
}
