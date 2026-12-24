import { describe, expect, it } from "vitest"
import type { Message } from "../../../../review/model.ts"
import { sampleConversation } from "../../../testing/samples.ts"
import { describeEmail, describeReplies, foldMessages, headingOf, linkToConversation } from "./Conversation.utils.ts"

const pinned = sampleConversation("t1")
const general = sampleConversation("t5")
const [message] = pinned.messages as readonly [Message]
const kat = { id: "kat", name: "Kat Larsson", memberCount: null }
const systems = { id: "systems", name: "Design systems", memberCount: 6 }

describe("naming a conversation", () => {
  it("says what it is about", () => {
    expect(headingOf(pinned)).toBe("Submit form button")
    expect(headingOf(general)).toBe("Whole run")
    expect(headingOf({ ...general, verdict: "rejected" })).toBe("Asked for changes")
    expect(headingOf({ ...general, verdict: "approved" })).toBe("Approved with a note")
  })

  it("counts replies without the first message", () => {
    expect(describeReplies(pinned)).toBe("1 reply")
    expect(describeReplies({ ...pinned, messages: [message] })).toBe("")
  })
})

it("links to the picture that a conversation is about, or to the run", () => {
  expect(linkToConversation("1042", pinned)).toMatchObject({
    params: { runId: "1042", changeId: "dialog--default" },
    search: { mode: "light-d", comments: "open", comment: "t1" }
  })
  expect(linkToConversation("1042", general)).toMatchObject({ search: { comments: "open", comment: "t5" } })
})

it("says who gets a message by email", () => {
  const mentioning = (...mentions: Message["mentions"]) => describeEmail({ ...message, mentions }, "ada")

  expect(mentioning(kat)).toBe("Kat gets this by email")
  expect(mentioning(systems)).toBe("6 people get this by email")
  expect(mentioning(kat, systems)).toBe("Kat and 1 more get this by email")
  expect(mentioning({ ...kat, id: "ada" })).toBeNull()
})

it("folds the middle of a long conversation", () => {
  const messages = Array.from({ length: 9 }, (_, index) => ({ ...message, id: `${index}` }))
  const { first, folded, last } = foldMessages(messages)

  expect([first, folded, last].map((part) => part.map(({ id }) => id))).toEqual([
    ["0"],
    ["1", "2", "3", "4", "5"],
    ["6", "7", "8"]
  ])
  expect(foldMessages(messages.slice(0, 6)).folded).toEqual([])
})
