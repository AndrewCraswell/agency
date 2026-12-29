import { stripVTControlCharacters } from "node:util"
import { describe, expect, it } from "vite-plus/test"
import { fullTerminal, otherTerminals } from "../fixtures/terminals.ts"
import type { Terminal } from "../terminal/terminal.ts"
import { drawGroups } from "./drawGroups.ts"
import { drawNotifications } from "./drawNotifications.ts"
import { drawRuns } from "./drawRuns.ts"
import { measure } from "./page.ts"

const title = "Refresh dialog and buttons, and move the focus back to where it was"
const { narrow, normal, smallest } = otherTerminals

const groups = {
  title,
  right: "20 minutes ago",
  groups: [
    {
      name: "Required",
      rows: [
        {
          name: "Lydia Bauer",
          details: ["Asked by Christopher Montgomery", "20 minutes ago"],
          marks: [{ label: "Approved", tone: "good" as const }]
        }
      ]
    }
  ],
  empty: "",
  next: []
}

const runs = {
  project: "contoso",
  waiting: [
    { name: "user/lydia/dialog-buttons-focus", title, author: "Christopher Montgomery", age: "20 minutes ago" }
  ],
  capturing: [],
  done: [],
  empty: "",
  note: "",
  next: []
}

const notifications = {
  unread: 0,
  notifications: [
    {
      name: "3f2a1c",
      event: "Christopher Montgomery asked you to review",
      age: "20 minutes ago",
      isNew: true,
      text: title,
      isTitle: true
    }
  ],
  next: []
}

const linesOf = (text: string) => stripVTControlCharacters(text).split("\n")
const wordsOf = (text: string) => linesOf(text).join(" ").replaceAll(/\s+/g, " ")

describe("a text that is longer than the window", () => {
  it.each<[string, Terminal]>([
    ["wide", fullTerminal],
    ["normal", normal],
    ["narrow", narrow],
    ["very small", smallest]
  ])("comes through in full in a %s one", (_name, terminal) => {
    for (const text of [
      drawGroups(groups, terminal),
      drawRuns(runs, terminal),
      drawNotifications(notifications, terminal)
    ]) {
      expect(Math.max(...text.split("\n").map(measure))).toBeLessThanOrEqual(terminal.columns)

      for (const word of [...title.split(" "), "Christopher Montgomery", "20 minutes ago"]) {
        expect(wordsOf(text)).toContain(word)
      }
    }
  })

  it("is cut in the second line when it is a comment", () => {
    const [notification] = notifications.notifications
    const comment = { ...notification!, text: `${title}. ${title}.`, isTitle: false }
    const lines = linesOf(drawNotifications({ ...notifications, notifications: [comment] }, narrow))
    const start = lines.findIndex((line) => line.includes("Refresh dialog"))

    expect(lines[start + 1]).toMatch(/…$/)
    expect(lines[start + 2]?.trim()).toBe("20 minutes ago")
  })

  it("keeps what belongs together on one line", () => {
    expect(linesOf(drawGroups({ ...groups, title: "Refresh dialog and buttons" }, narrow))).toEqual([
      "",
      "   ▀▄  Refresh dialog and  20 minutes ago",
      "       buttons",
      "",
      "   Required",
      "   Lydia Bauer",
      "     Approved",
      "     Asked by Christopher Montgomery",
      "     20 minutes ago"
    ])
  })

  it("puts what is beside a title below it where that saves a line", () => {
    const right = "christopher.montgomery@contoso.com"

    expect(linesOf(drawGroups({ ...groups, title: "Refresh dialog and buttons", right }, narrow)).slice(1, 3)).toEqual([
      "   ▀▄  Refresh dialog and buttons",
      `       ${right}`
    ])
  })

  it("stays on one line for another program", () => {
    const terminal = { ...narrow, isInteractive: false }

    expect(linesOf(drawGroups(groups, terminal)).find((line) => line.includes("Refresh"))).toContain(title)
    expect(linesOf(drawRuns(runs, terminal)).find((line) => line.includes("Refresh"))).toContain(title)
  })
})
