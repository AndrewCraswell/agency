import { isString } from "es-toolkit"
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

/** Normalize the three Fetch resource forms without coercing a Request to "[object Request]". */
export function requestUrl(input: string | URL | Request | undefined): string {
  if (input === undefined) {
    throw new TypeError("Expected a fetch request")
  }

  if (isString(input)) {
    return input
  }

  return "url" in input ? input.url : input.href
}

/** Require a text payload before reading a serialized request. */
export function requestText(body: RequestInit["body"]): string {
  if (!isString(body)) {
    throw new TypeError("Expected a text request body")
  }

  return body
}

/** Narrow a candidate to a member of a finite vocabulary without asserting its type. */
export function isMember<const Item extends string, Input>(
  values: ReadonlySet<Item> | readonly Item[],
  value: Input
): value is Input & Item {
  for (const item of values) {
    if (Object.is(value, item)) {
      return true
    }
  }

  return false
}
