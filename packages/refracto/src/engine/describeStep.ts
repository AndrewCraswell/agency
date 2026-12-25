import { isString } from "es-toolkit"
import type { RecordedCall, RecordedValue } from "./testRecorder.ts"

type FindCall = (id: string) => RecordedCall | undefined

/** What people do to an element. Any other event keeps its own name. */
const ACTIONS = new Map(
  Object.entries({
    click: "Click",
    dblClick: "Double-click",
    tripleClick: "Triple-click",
    hover: "Hover over",
    unhover: "Move away from",
    clear: "Clear"
  } satisfies Record<string, string>)
)

/** What people do without an element that is worth a mention. */
const GESTURES = new Map(
  Object.entries({
    tab: "Press Tab",
    upload: "Upload a file",
    copy: "Copy",
    cut: "Cut",
    paste: "Paste",
    pointer: "Move the pointer"
  } satisfies Record<string, string>)
)

/** The text that a check looks for says enough about it. */
const TEXT_CHECKS: ReadonlySet<string> = new Set([
  "toBe",
  "toContain",
  "toEqual",
  "toHaveAccessibleDescription",
  "toHaveAccessibleName",
  "toHaveDisplayValue",
  "toHaveTextContent",
  "toHaveValue",
  "toMatch",
  "toStrictEqual"
])

const QUERY = /^(?:get|find|query)(?:All)?By(?<kind>\w+)$/
const LONGEST_ELEMENT_TEXT = 50

/** Says what a call of a play function does, such as `Click “Submit form”`. A labelled step keeps its own words. */
export function describeStep(call: RecordedCall, find: FindCall): string {
  const { args, method, path } = call
  const [first, second] = args

  if (method === "step" && isString(first)) {
    return first
  }

  if (isCheck(call)) {
    return describeCheck(call, find)
  }

  if (QUERY.test(method)) {
    return `${method.startsWith("find") ? "Wait for" : "Find"} ${describeQuery(call) ?? "an element"}`
  }

  if (method === "waitFor") {
    return "Wait"
  }

  if (method === "waitForElementToBeRemoved") {
    return `Wait until ${describeTarget(first, find) ?? "an element"} is gone`
  }

  if (method === "type") {
    return `Type ${describeValue(second) ?? "text"}`
  }

  if (method === "keyboard") {
    return describeKeys(first)
  }

  if (method === "selectOptions" || method === "deselectOptions") {
    return `${method === "selectOptions" ? "Select" : "Deselect"} ${describeValue(second) ?? "an option"}`
  }

  const target = describeTarget(first, find) ?? "an element"

  if (ACTIONS.get(method)) {
    return `${ACTIONS.get(method)} ${target}`
  }

  return path[0] === "fireEvent"
    ? `Send “${method}” to ${target}`
    : (GESTURES.get(method) ?? capitalize(toWords(method)))
}

/** Whether a call checks something, such as the `toBe` of `expect(count).toBe(3)`. */
function isCheck({ path }: RecordedCall): boolean {
  return path[0] instanceof Object && path[0].__callId__.endsWith("] expect")
}

function describeCheck({ args, method, path }: RecordedCall, find: FindCall): string {
  const [expected] = args
  const not = path.includes("not") ? "not " : ""
  const isText = isString(expected) || (expected instanceof Object && expected?.__regexp__ !== undefined)

  if (TEXT_CHECKS.has(method) && isText && expected !== "") {
    return `Expect ${not}${describeValue(expected)}`
  }

  const owner = path[0]
  const subject = owner instanceof Object ? find(owner.__callId__)?.args[0] : undefined

  const verb = toWords(method)
    .replace(/^to /, "")
    .replace(/ or equal$/, " or equal to")

  const words = `${describeTarget(subject, find) ?? "it"} ${not}to ${verb}`

  if (method === "toHaveBeenCalledTimes") {
    return `Expect ${words.replace(/ times$/, "")} ${expected === 1 ? "once" : `${describeValue(expected)} times`}`
  }

  return ["Expect", words, args.length > 0 ? describeValue(expected) : null].filter((part) => part !== null).join(" ")
}

/** Names what a query looks for by what people see, or else by its role. */
function describeQuery({ args, method }: RecordedCall): string | null {
  const [first, options] = args

  if (QUERY.exec(method)?.groups?.kind !== "Role") {
    return describeValue(first)
  }

  const name = options instanceof Object ? describeValue(options?.name) : null

  return name ?? (isString(first) ? `the ${first}` : null)
}

/** Names what a step is about: an element, a function, or a plain value. */
function describeTarget(value: RecordedValue, find: FindCall): string | null {
  // A query that finds nothing returns null, which says nothing about what it looked for.
  if (value === undefined || value === null) {
    return null
  }

  if (!(value instanceof Object)) {
    return describeValue(value)
  }

  const { __callId__, __element__, __function__ } = value

  if (__callId__ !== undefined) {
    const call = find(__callId__)

    return call && QUERY.test(call.method) ? describeQuery(call) : null
  }

  if (__element__) {
    const text = __element__.innerText?.trim() ?? ""

    return text !== "" && text.length <= LONGEST_ELEMENT_TEXT && !text.includes("\n")
      ? `“${text}”`
      : `the ${__element__.localName}`
  }

  return __function__?.name || describeValue(value)
}

/** Writes a plain value, or returns null for one that would be long or say nothing. */
function describeValue(value: RecordedValue): string | null {
  if (isString(value)) {
    return `“${value}”`
  }

  if (value instanceof Object) {
    return value.__regexp__ ? `“${value.__regexp__.source.replaceAll(/^\^|\$$/g, "")}”` : null
  }

  return value?.toString() ?? String(value)
}

/** User Event writes a key that has a name in brackets, such as `{Enter}` or `[Tab]`. */
function describeKeys(keys: RecordedValue): string {
  const key = isString(keys) ? /^[{[](?<name>\w+)[}\]]$/.exec(keys)?.groups?.name : undefined

  return key ? `Press ${key}` : `Type ${describeValue(keys) ?? "text"}`
}

function toWords(name: string): string {
  return name.replaceAll(/[A-Z]/g, (letter) => ` ${letter.toLowerCase()}`)
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1)
}
