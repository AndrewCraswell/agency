import { expect, it } from "vite-plus/test"
import { sampleChange } from "../testing/samples.ts"
import { pickDifferent } from "./pickDifferent.ts"

const button = sampleChange("button--primary")
const dialog = sampleChange("dialog--default")

it("leaves out stories that look the same", () => {
  expect(pickDifferent([button, { ...button, id: "button--copy" }, dialog])).toEqual([button, dialog])
})
