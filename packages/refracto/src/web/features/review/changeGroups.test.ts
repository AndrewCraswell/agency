import { expect, it } from "vite-plus/test"
import { sampleChange } from "../../testing/samples.ts"
import { groupByComponent } from "./changeGroups.ts"

const button = sampleChange("button--primary")
const dialog = sampleChange("dialog--default")
const copy = { ...button, id: "button--copy" }

it("puts the stories of a component together, in the order of the first ones", () => {
  const groups = groupByComponent([button, dialog, copy])

  expect(groups.map(({ title, changes }) => [title, changes.length])).toEqual([
    [button.title, 2],
    [dialog.title, 1]
  ])
})
