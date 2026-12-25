import { describe, expect, it } from "vite-plus/test"
import { createDemoSource } from "../../../../../demo/createDemoSource.ts"
import type { Notice } from "../../../../review/model.ts"
import { describeEvent, filterNotices, groupNotices } from "./InboxPage.utils.ts"

const now = new Date("2026-03-12T10:30:00")
const [sample] = await createDemoSource().listNotices()

function createNotice(change: Partial<Notice>): Notice {
  return { ...sample!, isUnread: false, createdAt: now.toISOString(), ...change }
}

const idsOf = (notices: readonly Notice[]) => notices.map(({ id }) => id)

it("says who did what", () => {
  const by = { id: "kat", name: "Kat Smith", email: null }

  expect(describeEvent({ by, kind: "mention" })).toBe("Kat Smith mentioned you")
  expect(describeEvent({ by, kind: "review" })).toBe("Kat Smith asked you to review")
})

describe("choosing messages", () => {
  const notices = [
    createNotice({ id: "a", kind: "mention", isUnread: true }),
    createNotice({ id: "b", kind: "reply" }),
    createNotice({ id: "c", kind: "review" })
  ]

  it.each([
    ["all", ["a", "b", "c"]],
    ["unread", ["a"]],
    ["mentions", ["a"]],
    ["reviews", ["c"]]
  ] as const)("shows %s", (filter, expected) => {
    expect(idsOf(filterNotices(notices, filter, undefined))).toEqual(expected)
  })

  it("keeps the open message, even when it was read just now", () => {
    expect(idsOf(filterNotices(notices, "unread", "b"))).toEqual(["a", "b"])
  })
})

describe("grouping messages", () => {
  it("goes by day", () => {
    const groups = groupNotices(
      [
        createNotice({ id: "a" }),
        createNotice({ id: "b", createdAt: new Date("2026-03-11T18:00:00").toISOString() }),
        createNotice({ id: "c", createdAt: new Date("2026-03-11T09:00:00").toISOString() })
      ],
      now
    )

    expect(groups.map(({ title, notices }) => [title, idsOf(notices)])).toEqual([
      ["Today", ["a"]],
      ["Yesterday", ["b", "c"]]
    ])
  })

  it("goes by run when there are many, with the latest news first", () => {
    const runs = [
      { id: "1050", title: "Calmer colors" },
      { id: "1042", title: "New buttons" }
    ]

    const notices = Array.from({ length: 14 }, (_, index) =>
      createNotice({ id: `n${index}`, run: runs[index % runs.length]! })
    )

    const groups = groupNotices(notices, now)

    expect(groups.map(({ title, notices: about, isDay }) => [title, about.length, isDay])).toEqual([
      ["Calmer colors", 7, false],
      ["New buttons", 7, false]
    ])
  })
})
