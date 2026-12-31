import { stripVTControlCharacters } from "node:util"
import { localFolder } from "@better-apps/refracto/adapters/localFolder"
import { summarizeRun } from "@better-apps/refracto/engine/gate"
import { newStory } from "@better-apps/refracto/fixtures/newStories"
import { createResult, createRun } from "@better-apps/refracto/fixtures/results"
import { sliceRun } from "@better-apps/refracto/slicedRun"
import { expect, it, onTestFinished, vi } from "vite-plus/test"
import { fullTerminal, otherTerminals } from "./fixtures/terminals.ts"
import { showRun } from "./showRun.ts"
import { createLiveLines } from "./terminal/createLiveLines.ts"
import type { Terminal } from "./terminal/terminal.ts"

/** Follows only the codes that live lines use, and returns what a person would see. */
function createScreen() {
  const lines = [""]
  let row = 0

  function write(text: string): boolean {
    // eslint-disable-next-line no-control-regex -- The codes of a terminal start with one.
    for (const [part, count, code] of text.matchAll(/\u001B\[(\d*)([ABJK])|\n|\r|\u001B\[[\d;]*m|[^\u001B\n\r]+/g)) {
      if (code === "A" || code === "B") {
        row += Number(count) * (code === "A" ? -1 : 1)
      } else if (code === "J") {
        lines.splice(row, Infinity, "")
      } else if (code === "K") {
        lines[row] = ""
      } else if (part === "\n") {
        row += 1
        lines[row] ??= ""
      } else if (part !== "\r") {
        lines[row] += stripVTControlCharacters(part)
      }
    }

    return true
  }

  /** Like a terminal, gives a line several rows when the window gets too narrow for it. */
  function wrap(columns: number) {
    const rows = lines.flatMap((line) => line.match(new RegExp(`.{1,${columns}}`, "g")) ?? [""])
    lines.splice(0, Infinity, ...rows)
    row = lines.length - 1
  }

  return { write, wrap, read: () => lines.join("\n") }
}

function startRun(terminal: Terminal) {
  vi.useFakeTimers()
  onTestFinished(() => void vi.useRealTimers())
  const screen = createScreen()
  let size = { columns: terminal.columns, rows: terminal.rows }
  const { report, stop } = showRun(terminal, { write: screen.write, readSize: () => size })
  onTestFinished(stop)

  return {
    report,
    stop,
    read: screen.read,
    resize: (columns: number, rows: number) => {
      size = { columns, rows }
      screen.wrap(columns)
    }
  }
}

it("writes only the lines that changed, and leaves nothing behind", () => {
  const screen = createScreen()
  const write = vi.fn<(text: string) => boolean>(screen.write)
  const live = createLiveLines({ write }, { columns: 80, rows: 24 })
  screen.write("above\n")
  live.update(["one", "two", "three"])
  live.update(["one", "2", "three"])

  expect(screen.read()).toBe("above\none\n2\nthree\n")
  expect(write.mock.lastCall?.[0]).not.toContain("three")

  live.update(["one"])
  expect(screen.read()).toBe("above\none\n")

  live.clear()
  expect(screen.read()).toBe("above\n")
})

it("shows how far a run is, and then only its result", async () => {
  const { report, read } = startRun(otherTerminals.noColor)
  const results = [newStory("card"), createResult()]
  const run = { ...createRun(results), project: "Contoso web UI", branch: "user/lydia/buttons" }
  report({ type: "started", project: run.project, branch: run.branch })
  report({ type: "building", command: "storybook build" })
  await vi.advanceTimersByTimeAsync(12_000)
  expect(read()).toContain("Building the Storybook")

  report({ type: "built", ms: 12_000 })
  report({ type: "capturing", total: 4, workers: 2, stories: 2, modes: 2, reason: null })
  results.forEach((result) => report({ type: "storyCaptured", result, blobs: localFolder("unused") }))
  await vi.advanceTimersByTimeAsync(4000)

  expect(read()).toMatch(/Built the Storybook +12 s\n/)
  expect(read()).toMatch(/Found 2 stories in 2 modes/)
  expect(read()).toMatch(/Taking pictures +2 of 4, 4 s left\n/)
  // Without pictures, the list has only the stories with news.
  expect(read()).toMatch(/\n +\S.* card\n/)
  expect(read()).not.toContain("button--primary")

  await report({
    type: "reported",
    run: sliceRun(run),
    blobs: localFolder("unused"),
    summary: summarizeRun(run),
    files: []
  })

  expect(read()).toMatch(/^\n +.*Contoso web UI +user\/lydia\/buttons\n\n.*2 pictures of 2 stories/)
  expect(read()).toContain("refracto review")
  expect(read()).not.toContain("Taking pictures")
})

it("draws a run again when the size of the window changes", async () => {
  const { report, stop, read, resize } = startRun(otherTerminals.noColor)
  report({ type: "started", project: "shop", branch: "main" })
  report({ type: "building", command: "storybook build" })
  report({ type: "built", ms: 1000 })
  report({ type: "capturing", total: 40, workers: 2, stories: 40, modes: 1, reason: null })

  for (let index = 0; index < 8; index += 1) {
    report({ type: "storyCaptured", result: newStory(`card-${index}`), blobs: localFolder("unused") })
  }

  await vi.advanceTimersByTimeAsync(500)
  expect(read().match(/card-/g)).toHaveLength(8)

  resize(50, 40)
  await vi.advanceTimersByTimeAsync(500)
  expect(read().match(/Built the Storybook/g)).toHaveLength(1)
  expect(read().match(/Taking pictures/g)).toHaveLength(1)
  expect(
    read()
      .split("\n")
      .every((line) => line.length <= 50)
  ).toBe(true)

  // Only the newest stories fit.
  resize(50, 12)
  await vi.advanceTimersByTimeAsync(500)
  expect(read().match(/card-\d/g)).toEqual(["card-5", "card-6", "card-7"])

  stop()
  expect(read().trimEnd()).toMatch(/shop\s+main$/)
})

it("shows only the last lines in a window that is too low for all of them", () => {
  const screen = createScreen()
  const live = createLiveLines(screen, { columns: 80, rows: 3 })
  live.update(["one", "two", "three"])

  expect(screen.read()).toBe("two\nthree\n")
})

it("takes its progress away when a run stops early", async () => {
  const { report, stop, read } = startRun(fullTerminal)
  report({ type: "started", project: "shop", branch: "main" })
  const heading = read()
  report({ type: "building", command: "storybook build" })
  await vi.advanceTimersByTimeAsync(500)
  stop()
  await vi.advanceTimersByTimeAsync(500)

  expect(read().trimEnd()).toMatch(/shop +main$/)
  expect(heading).toContain("shop")
})
