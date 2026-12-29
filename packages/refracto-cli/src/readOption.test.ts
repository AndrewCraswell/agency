import { expect, it } from "vite-plus/test"
import { readPercent } from "./readOption.ts"

it.each([
  ["0", 0],
  ["0.1", 0.1],
  ["0.1%", 0.1],
  ["100", 100],
  [undefined, undefined]
])("reads the percentage %s", (typed, percent) => {
  expect(readPercent("ignore-below", typed)).toBe(percent)
})

it.each(["", "%", "-1", "101", "some"])("refuses the percentage %j", (typed) => {
  expect(() => readPercent("ignore-below", typed)).toThrow("--ignore-below needs a number from 0 to 100")
})
