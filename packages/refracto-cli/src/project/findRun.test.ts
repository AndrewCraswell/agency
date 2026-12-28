import { expect, it } from "vite-plus/test"
import { readProjectOfRun, readRunName } from "./findRun.ts"

const ID = "2026-03-02T10-00-00-5123-1Z"
const ADDRESS = `https://app.refracto.dev/projects/k3v9x2/runs/${ID}`

it.each([
  ["142", { type: "pullRequest", number: 142 }],
  ["#142", { type: "pullRequest", number: 142 }],
  [ID, { type: "id", id: ID }],
  [ADDRESS, { type: "id", id: ID }],
  [`${ADDRESS}/button--primary?mode=dark`, { type: "id", id: ID }],
  ["9b1f0c4", { type: "commit", commit: "9b1f0c4" }],
  ["user/lydia/buttons", { type: "branch", branch: "user/lydia/buttons" }],
  ["main", { type: "branch", branch: "main" }]
])("reads what someone means with %s", (typed, name) => {
  expect(readRunName(typed)).toEqual(name)
})

it("finds the project in an address", () => {
  expect(readProjectOfRun(ADDRESS)).toBe("k3v9x2")
  expect(readProjectOfRun(ID)).toBeUndefined()
})
