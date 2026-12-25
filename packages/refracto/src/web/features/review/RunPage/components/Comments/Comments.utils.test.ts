import { describe, expect, it } from "vite-plus/test"
import { reviewRun, sampleConversation } from "../../../../../testing/samples.ts"
import { bundleComments, groupComments } from "./Comments.utils.ts"

const all = ["t1", "t2", "t3", "t4", "t6"].map(sampleConversation)

const show = (options: Partial<Parameters<typeof groupComments>[2]>) =>
  groupComments(reviewRun, all, { filter: "open", search: "", meId: "ada", ...options }).map(
    ({ label, conversations }) => [label, conversations.map(({ id }) => id)]
  )

describe("the list of comments", () => {
  it("starts with what holds up the run, then the story on screen", () => {
    expect(show({ changeId: sampleConversation("t1").place?.changeId })).toEqual([
      ["Has to be resolved first", ["t3"]],
      ["This story", ["t1"]],
      ["Rest of the run", ["t2", "t4"]]
    ])
  })

  it("shows resolved ones on their own", () => {
    expect(show({ filter: "resolved" })).toEqual([["Conversations", ["t6"]]])
  })

  it("finds what someone said", () => {
    const [first] = sampleConversation("t2").messages

    expect(show({ search: `  ${first?.text.slice(0, 12).toUpperCase()}` })).toEqual([["Conversations", ["t2"]]])
  })

  it("leaves out what has nothing to do with someone", () => {
    expect(show({ filter: "me", meId: "nobody" })).toEqual([])
  })
})

it("puts many conversations about one story on one line", () => {
  const copies = ["a", "b", "c"].map((id) => ({ ...sampleConversation("t2"), id }))
  const lines = bundleComments([sampleConversation("t1"), ...copies, sampleConversation("t4")])

  expect(lines.map((line) => line.map(({ id }) => id))).toEqual([["t1"], ["a", "b", "c"], ["t4"]])
})
