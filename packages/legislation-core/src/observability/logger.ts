import { isDataObject } from "@repo/legislation-core/input"
import { isPrimitive, isBoolean, isFunction, isNumber, isString, isSymbol } from "es-toolkit"

const levelPriority = {
  debug: 10,
  error: 40,
  info: 20,
  warn: 30
} satisfies Record<LogLevel, number>

export type LogLevel = "debug" | "info" | "warn" | "error"

export type LogValue =
  | string
  | boolean
  | number
  | bigint
  | null
  | undefined
  | Date
  | Error
  | readonly LogValue[]
  | { readonly [key: string]: LogValue }

export type LogContext = Readonly<Record<string, LogValue>>

const sensitiveKey = /token|secret|password|api[-_]?key|authorization|cookie/i

function sanitizeValue(value: LogValue, key: string): LogValue {
  if (sensitiveKey.test(key)) {
    return "[REDACTED]"
  }

  if (isString(value)) {
    return value
      .replaceAll(/Bearer\s+[^\s]+/gi, "Bearer [REDACTED]")
      .replaceAll(/(postgres(?:ql)?:\/\/[^:\s/]+:)[^@\s]+@/gi, "$1[REDACTED]@")
      .slice(0, 4000)
  }

  if (Array.isArray(value)) {
    return value.slice(0, 100).map((item) => sanitizeValue(item, key))
  }

  if (isDataObject(value)) {
    return Object.fromEntries(
      Object.entries(value).map(([childKey, child]) => [childKey, sanitizeValue(child, childKey)])
    )
  }

  return value
}

export function sanitizeLogContext(context: LogContext): LogContext {
  return Object.fromEntries(Object.entries(context).map(([key, value]) => [key, sanitizeValue(value, key)]))
}

export type Logger = Readonly<{
  debug: (message: string, context?: LogContext) => void
  error: (message: string, context?: LogContext) => void
  info: (message: string, context?: LogContext) => void
  warn: (message: string, context?: LogContext) => void
}>

type LoggerOptions = Readonly<{
  clock?: () => Date
  level: LogLevel
  service: string
  write?: (line: string) => void
}>

export function errorContext(cause: unknown) {
  if (cause instanceof Error) {
    return {
      ...errorCauseContext(cause.cause),
      errorMessage: sanitizeValue(cause.message, "errorMessage"),
      errorName: cause.name
    }
  }

  return { errorType: errorKind(cause) }
}

function errorCauseContext(cause: unknown) {
  if (cause instanceof Error) {
    return {
      causeMessage: sanitizeValue(cause.message, "causeMessage"),
      causeName: cause.name
    }
  }

  return cause === undefined ? {} : { causeType: errorKind(cause) }
}

export function createLogger(options: LoggerOptions): Logger {
  const clock = options.clock ?? (() => new Date())
  const write = options.write ?? ((line) => process.stdout.write(`${line}\n`))

  function log(level: LogLevel, message: string, context: LogContext = {}) {
    if (levelPriority[level] < levelPriority[options.level]) {
      return
    }

    write(
      JSON.stringify({
        timestamp: clock().toISOString(),
        level,
        service: options.service,
        message,
        ...sanitizeLogContext(context)
      })
    )
  }

  return {
    debug: (message, context) => log("debug", message, context),
    error: (message, context) => log("error", message, context),
    info: (message, context) => log("info", message, context),
    warn: (message, context) => log("warn", message, context)
  }
}

function errorKind(cause: unknown) {
  if (cause === undefined) {
    return "undefined"
  }

  if (isString(cause)) {
    return "string"
  }

  if (isNumber(cause)) {
    return "number"
  }

  if (isBoolean(cause)) {
    return "boolean"
  }

  if (isFunction(cause)) {
    return "function"
  }

  if (isSymbol(cause)) {
    return "symbol"
  }

  if (cause !== null && isPrimitive(cause)) {
    return "bigint"
  }

  return "object"
}
