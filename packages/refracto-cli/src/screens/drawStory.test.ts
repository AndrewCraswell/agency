import { stripVTControlCharacters } from "node:util"
import type { Box } from "@better-apps/refracto/contracts/runRecord"
import { expect, it } from "vite-plus/test"
import { otherTerminals } from "../fixtures/terminals.ts"
import type { Pixels } from "../terminal/scalePicture.ts"
import type { Terminal } from "../terminal/terminal.ts"
import type { IssueOnScreen } from "./drawIssue.ts"
import { drawStory, type StoryView } from "./drawStory.ts"
import { measure } from "./page.ts"

const { blocks, narrow, noColor, normal, smallest } = otherTerminals
const narrowBlocks: Terminal = { ...narrow, pictures: "blocks" }

function paint(width: number, height: number): Pixels {
  return { width, height, data: new Uint8Array(width * height * 4).fill(255) }
}

const AREAS: Box[] = [
  [20, 2900, 80, 40],
  [10, 10, 60, 12]
]

const issue: IssueOnScreen = {
  title: "Elements must meet minimum color contrast ratio thresholds",
  rule: "color-contrast",
  standard: "1.4.3 AA",
  impact: "serious",
  html: `<button class="save">Save draft</button>`,
  elements: 3,
  boxes: [[10, 10, 50, 20]],
  onlyIn: null
}

/** A story whose picture changed in one place. */
const changed: StoryView = {
  name: "dialog--with-a-form",
  id: "dialog--with-a-form",
  file: "src/Dialog/Dialog.stories.tsx",
  age: "12 minutes ago",
  states: ["changed"],
  modes: ["light-desktop", "dark-desktop"].map((mode, index) => ({
    mode,
    isShown: index === 0,
    states: ["changed"],
    share: 0.036,
    areas: [[20, 40, 80, 40]],
    sizeChanged: false,
    size: [300, 150]
  })),
  before: paint(300, 150),
  after: paint(300, 150),
  difference: paint(300, 150),
  areas: [[20, 40, 80, 40]],
  area: null,
  files: ["pictures/dialog/before.png", "pictures/dialog/after.png", "pictures/dialog/difference.png"],
  note: null,
  problems: [],
  hasPassedTest: true,
  issues: [],
  hasNewIssues: false,
  ignoredIssues: 0,
  wasChecked: true,
  toDecide: { image: true, violations: false },
  needsFix: false,
  canOpen: true,
  options: "",
  decideOptions: "",
  address: null
}

/** A page that changed at its start and at its end. */
const large: StoryView = {
  ...changed,
  before: paint(400, 3000),
  after: paint(400, 3000),
  difference: paint(400, 3000),
  areas: AREAS
}

const broken: StoryView = {
  ...changed,
  states: ["failed", "accessibility", "changed"],
  problems: [
    {
      title: "Test failed",
      message: [`expected '${"long ".repeat(60)}' to equal 'Success'`],
      place: "src/Dialog/Dialog.stories.tsx:42",
      facts: [{ label: "Step", value: "Submit the form that has a very long name for a step" }],
      modes: ["light-desktop"]
    }
  ],
  issues: [issue],
  hasNewIssues: true,
  toDecide: { image: true, violations: true },
  needsFix: true
}

const settled: StoryView = {
  ...changed,
  states: ["approved"],
  ignoredIssues: 2,
  toDecide: { image: false, violations: false },
  canOpen: false
}

function draw(view: StoryView, terminal: Terminal): string {
  return stripVTControlCharacters(drawStory(view, terminal))
}

it.each([
  ["a changed story", changed],
  ["a large page", large],
  ["a story with every problem", broken],
  ["a settled story", settled]
])("never makes %s wider than the window", (_name, view) => {
  for (const terminal of [blocks, noColor, narrowBlocks, smallest]) {
    const widest = Math.max(...drawStory(view, terminal).split("\n").map(measure))

    expect(widest).toBeLessThanOrEqual(terminal.columns)
  }
})

it.each([
  ["a changed story", changed],
  ["a large page", large]
])("fits %s into a normal window", (_name, view) => {
  const lines = drawStory(view, { ...normal, pictures: "blocks" }).split("\n")

  // The next command also needs a line.
  expect(lines.length).toBeLessThan(normal.rows)
})

it("goes from one area to the next, and asks for a decision only after the last", () => {
  const first = draw(large, blocks)
  const last = draw({ ...large, area: 2 }, blocks)

  expect(first).toContain("1  of 2 areas")
  expect(first).toContain("refracto show dialog--with-a-form --area 2")
  expect(first).not.toContain("refracto approve")
  expect(last).toContain("2  of 2 areas")
  expect(last).not.toContain("--area")
  expect(last).toContain("refracto approve dialog--with-a-form")
})

it("names the files only when there are no pictures", () => {
  const text = draw(changed, noColor)

  expect(text).toContain("before.png")
  expect(text).toContain("refracto open dialog--with-a-form")
  expect(draw(changed, blocks)).not.toContain("before.png")
})

it("keeps every command and every value whole in a narrow window", () => {
  const text = draw(broken, narrowBlocks).replaceAll(/\s+/g, " ")

  expect(text).toContain('refracto ignore dialog--with-a-form --reason "Fix is planned"')
  expect(text).toContain("Submit the form that has a very long name for a step")
  expect(text).toContain("src/Dialog/Dialog.stories.tsx:42")
})

it("names the only mode of a story just when its picture differs", () => {
  const [mode] = changed.modes
  const same = { ...mode!, share: null, areas: [], size: null }

  expect(draw({ ...changed, modes: [mode!] }, noColor)).toContain("light-desktop  ")
  expect(draw({ ...changed, modes: [same], files: [] }, noColor)).not.toContain("light-desktop")
})

it("asks for nothing when nothing is open", () => {
  const text = draw(settled, noColor)

  expect(text).toContain("2 ignored accessibility issues")
  expect(text).not.toContain("refracto ")
})
