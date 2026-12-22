import type { JsonFields } from "@repo/legislation-core/input"
import { isDataObject } from "@repo/legislation-core/input"
import { isString } from "es-toolkit"
import { z } from "zod"

const legislationErrorSchema = z.object({
  name: z.literal("LegislationError"),
  category: z.enum([
    "conflict",
    "dependency_unavailable",
    "forbidden",
    "internal",
    "invalid_request",
    "not_found",
    "payload_too_large",
    "precondition_failed",
    "unprocessable",
    "unauthorized"
  ]),
  message: z.string(),
  details: z.record(z.string(), z.json().optional()).optional()
})

export type LegislationErrorCategory = z.infer<typeof legislationErrorSchema>["category"]

export type LegislationErrorOptions = ErrorOptions & Readonly<{ details?: Readonly<JsonFields> }>

export class LegislationError extends Error {
  readonly category: LegislationErrorCategory
  readonly details: Readonly<JsonFields> | undefined

  constructor(category: LegislationErrorCategory, message: string, options?: LegislationErrorOptions) {
    super(message, options)
    this.category = category
    this.details = options?.details
    this.name = "LegislationError"
  }
}

export function postgresErrorCode(cause: unknown): string | undefined {
  const visited = new Set<unknown>()
  let current = cause

  while (isDataObject(current) && !visited.has(current)) {
    visited.add(current)

    if ("code" in current && isString(current.code) && /^[0-9A-Z]{5}$/.test(current.code)) {
      return current.code
    }

    current = "cause" in current ? current.cause : undefined
  }

  return undefined
}

export function normalizeLegislationError(cause: unknown): LegislationError {
  if (cause instanceof LegislationError) {
    return cause
  }

  const domainError = legislationErrorSchema.safeParse(cause)

  if (domainError.success && cause instanceof Error) {
    return new LegislationError(domainError.data.category, domainError.data.message, {
      cause: cause,
      details: domainError.data.details
    })
  }

  const code = postgresErrorCode(cause)

  if (code === "57014") {
    return new LegislationError("dependency_unavailable", "The database query timed out. Try again.", {
      cause: cause,
      details: { reason: "timeout", retryable: true }
    })
  }

  if (code?.startsWith("08") || code === "53300" || code === "57P01") {
    return new LegislationError("dependency_unavailable", "The database is temporarily unavailable.", {
      cause: cause,
      details: { retryable: true }
    })
  }

  return new LegislationError("internal", "The request could not be completed", { cause: cause })
}
