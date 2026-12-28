import { stripVTControlCharacters } from "node:util"
import { describe, expect, it } from "vite-plus/test"
import { fullTerminal, otherTerminals } from "../fixtures/terminals.ts"
import { drawProblem } from "./drawProblem.ts"
import { drawSignIn } from "./drawSignIn.ts"
import { measure } from "./page.ts"

const view = {
  title: "Sign in",
  code: "WDJB-MJHT",
  page: "https://app.refracto.dev/terminal",
  link: "https://app.refracto.dev/terminal#WDJB-MJHT",
  isBrowserOpen: true,
  secondsLeft: 281,
  lifeSeconds: 300,
  tick: 0
}

describe("drawSignIn", () => {
  it("draws the code in large letters only where they fit", () => {
    const small = { ...fullTerminal, rows: 14 }

    expect(drawSignIn(view, fullTerminal).join("\n")).not.toContain("WDJB-MJHT")

    for (const terminal of [small, otherTerminals.narrow, otherTerminals.onlyLetters]) {
      expect(drawSignIn(view, terminal).join("\n")).toContain("WDJB-MJHT")
    }
  })

  it("never writes past the edge, and never says less than how long is left", () => {
    for (const terminal of [fullTerminal, ...Object.values(otherTerminals)]) {
      const lines = drawSignIn(view, terminal)

      expect(Math.max(...lines.map(measure))).toBeLessThanOrEqual(terminal.columns)
      expect(lines.join("\n")).toContain("4:41 left")
    }
  })

  it("gives another program the whole address and the code", () => {
    expect(drawSignIn(view, { ...fullTerminal, isInteractive: false })).toEqual([
      "Open https://app.refracto.dev/terminal#WDJB-MJHT",
      "Only continue there if it shows this code: WDJB-MJHT"
    ])
  })
})

describe("drawProblem", () => {
  it("says what happened, what it means, and what helps", () => {
    const text = drawProblem(
      {
        message: "app.refracto.dev isn't answering. Runs on this computer still work.",
        next: "refracto status",
        nextReason: "See the newest one"
      },
      otherTerminals.noColor
    )

    expect(stripVTControlCharacters(text).split("\n")).toEqual([
      "",
      "   × app.refracto.dev isn't answering",
      "     Runs on this computer still work.",
      "",
      expect.stringMatching(/^ {3}❯ refracto status +See the newest one$/)
    ])
  })

  it("keeps every word of a long message", () => {
    const message = "The build failed with a long message that has no end. ".repeat(6).trim()
    const text = drawProblem({ message, next: null, nextReason: null }, otherTerminals.narrow)

    expect(stripVTControlCharacters(text).match(/build/g)).toHaveLength(6)
  })
})
