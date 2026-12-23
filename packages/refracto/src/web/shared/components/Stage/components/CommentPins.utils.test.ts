import { describe, expect, it } from "vitest"
import { sampleConversation } from "../../../../testing/samples.ts"
import { findPart, groupPins, spanArea } from "./CommentPins.utils.ts"

const size = { width: 400, height: 200 }
const at = (id: string, x: number, y: number) => ({
  ...sampleConversation("t1"),
  id,
  place: { changeId: "", shotId: "", x, y, area: null, part: null }
})
const idsOf = (groups: ReturnType<typeof groupPins>) =>
  groups.map((group) => group.map(({ conversation }) => conversation.id))

describe("pins that are close together", () => {
  const conversations = [at("a", 0.5, 0.5), at("b", 0.55, 0.5), at("c", 0.9, 0.5)]

  it("become one pin", () => {
    expect(idsOf(groupPins(conversations, size, null))).toEqual([["a", "b"], ["c"]])
  })

  it("stand apart when the picture is large enough", () => {
    expect(idsOf(groupPins(conversations, { width: 4000, height: 2000 }, null))).toEqual([["a"], ["b"], ["c"]])
  })

  it("let the open one stand alone", () => {
    expect(idsOf(groupPins(conversations, size, "b"))).toEqual([["a"], ["b"], ["c"]])
  })

  it("leave out conversations about the whole run", () => {
    expect(groupPins([sampleConversation("t5")], size, null)).toEqual([])
  })
})

it("names the smallest part under the pointer", () => {
  const parts = [
    { name: "Dialog", box: [0, 0, 400, 200] as const },
    { name: "Close button", box: [360, 10, 30, 30] as const }
  ]

  expect(findPart(parts as never, { x: 0.93, y: 0.1 }, size)?.name).toBe("Close button")
  expect(findPart(parts as never, { x: 0.1, y: 0.9 }, size)?.name).toBe("Dialog")
  expect(findPart([], { x: 0.1, y: 0.9 }, size)).toBeNull()
})

it("marks an area from any corner, and never beyond the picture", () => {
  expect(spanArea({ x: 0.75, y: 0.5 }, { x: 0.25, y: 1.4 })).toEqual([0.25, 0.5, 0.5, 0.5])
})
