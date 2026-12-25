import { expect, it } from "vite-plus/test"
import { describeStep } from "./describeStep.ts"
import type { RecordedCall, RecordedValue } from "./testRecorder.ts"

const call = (method: string, args: RecordedValue[] = [], path: RecordedCall["path"] = []): RecordedCall => ({
  id: `story [0] ${method}`,
  parentId: null,
  method,
  path,
  args,
  isStep: true,
  durationMs: 1,
  failedCallId: null
})

const resultOf = ({ id }: RecordedCall) => ({ __callId__: id })
const pattern = (source: string) => ({ __regexp__: { source, flags: "i" } })
const element = (localName: string, innerText = "") => ({ __element__: { localName, innerText } })

const submit = call("getByRole", ["button", { name: "Submit form" }])
const dialog = call("findByRole", ["dialog"])

/** Describes a call whose first value is what a query returned. */
const onButton = (method: string, path: RecordedCall["path"] = ["userEvent"], ...args: RecordedValue[]) =>
  describeStep(call(method, [resultOf(submit), ...args], path), () => submit)

/** Describes `expect(subject).matcher(expected)`. */
function check(subject: RecordedValue, matcher: string, expected: RecordedValue[] = [], words: string[] = []) {
  const expectCall = call("expect", [subject])
  const calls = new Map([expectCall, submit].map((known) => [known.id, known]))

  return describeStep(call(matcher, expected, [resultOf(expectCall), ...words]), (id) => calls.get(id))
}

it("keeps the words of a labelled step", () => {
  expect(describeStep(call("step", ["Open the dialog"]), () => undefined)).toBe("Open the dialog")
})

it("says what a person does", () => {
  expect([
    onButton("click"),
    onButton("hover"),
    onButton("type", ["userEvent"], "Ada"),
    onButton("selectOptions", ["userEvent"], "Large"),
    onButton("keyDown", ["fireEvent"]),
    describeStep(call("keyboard", ["{Enter}"]), () => undefined),
    describeStep(call("keyboard", ["abc"]), () => undefined),
    describeStep(call("tab"), () => undefined),
    describeStep(call("click", [element("li", "First")]), () => undefined),
    describeStep(call("click", [element("ul", "First\nSecond")]), () => undefined),
    describeStep(call("click", [{}]), () => undefined)
  ]).toEqual([
    "Click “Submit form”",
    "Hover over “Submit form”",
    "Type “Ada”",
    "Select “Large”",
    "Send “keyDown” to “Submit form”",
    "Press Enter",
    "Type “abc”",
    "Press Tab",
    "Click “First”",
    "Click the ul",
    "Click an element"
  ])
})

it("says what a test looks for", () => {
  expect([
    describeStep(dialog, () => undefined),
    describeStep(call("findByText", [pattern("^Sent$")]), () => undefined),
    describeStep(submit, () => undefined),
    describeStep(call("waitForElementToBeRemoved", [resultOf(submit)]), () => submit),
    describeStep(call("waitFor"), () => undefined)
  ]).toEqual([
    "Wait for the dialog",
    "Wait for “Sent”",
    "Find “Submit form”",
    "Wait until “Submit form” is gone",
    "Wait"
  ])
})

it("says what a test checks", () => {
  expect([
    check("Failed", "toBe", ["Success"]),
    check(resultOf(submit), "toHaveTextContent", ["Failed"], ["not"]),
    check(resultOf(submit), "toBeVisible"),
    check(null, "toBeInTheDocument", [], ["not"]),
    check(3, "toBe", [4]),
    check(3, "toBeLessThanOrEqual", [4]),
    check({ __function__: { name: "onSend" } }, "toHaveBeenCalledTimes", [1]),
    check({ __function__: { name: "onSend" } }, "toHaveBeenCalledTimes", [2]),
    check({}, "toEqual", [{}])
  ]).toEqual([
    "Expect “Success”",
    "Expect not “Failed”",
    "Expect “Submit form” to be visible",
    "Expect it not to be in the document",
    "Expect 3 to be 4",
    "Expect 3 to be less than or equal to 4",
    "Expect onSend to have been called once",
    "Expect onSend to have been called 2 times",
    "Expect it to equal"
  ])
})
