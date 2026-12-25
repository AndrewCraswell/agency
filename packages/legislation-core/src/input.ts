import { isObjectLike } from "es-toolkit/compat"

/** Objects, including arrays and class instances. Excludes null and callable values. */
export function isDataObject(value: unknown): value is object {
  return isObjectLike(value)
}

// Wire objects may omit optional properties. Absent keys read as undefined.
export type JsonFields = { [key: string]: JsonValue | undefined }

export type JsonValue = string | number | boolean | null | readonly (JsonValue | undefined)[] | JsonFields

/** SQL results include native dates before HTTP or MCP serialization. */
export type QueryResult =
  | string
  | boolean
  | number
  | Date
  | null
  | undefined
  | readonly QueryResult[]
  | { readonly [key: string]: QueryResult }

/** Decode external input before calling domain code. Keep the parser's input and the operation's options. */
export function withParsedInput<Input, Parsed, Options extends unknown[], Result>(
  schema: { parse(value: Input): Parsed },
  operation: (parsed: Parsed, ...options: Options) => Result
) {
  return (value: Input, ...options: Options) => operation(schema.parse(value), ...options)
}

/** A decoding failure must reject the task promise just like an operation failure. */
export function runWithParsedInput<Input, Parsed, Options extends unknown[], Result>(
  schema: { parse(value: Input): Parsed },
  operation: (parsed: Parsed, ...options: Options) => Promise<Result>
) {
  return async (value: Input, ...options: Options) => operation(schema.parse(value), ...options)
}
