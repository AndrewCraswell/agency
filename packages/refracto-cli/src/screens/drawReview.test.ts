import { stripVTControlCharacters } from "node:util"
import type { Box } from "@better-apps/refracto/contracts/runRecord"
import { expect, it } from "vite-plus/test"
import { fullTerminal, otherTerminals } from "../fixtures/terminals.ts"
import type { Pixels } from "../terminal/scalePicture.ts"
import { drawReview, type IssuesStep, type PictureStep, type ReviewView } from "./drawReview.ts"

const WHITE = [255, 255, 255, 255]
const RED = [255, 0, 0, 255]

/** A white picture with one red area. */
function paint(width: number, height: number, [left, top, areaWidth, areaHeight]: Box): Pixels {
  const pixels = Array.from({ length: width * height }, (_pixel, index) => {
    const [x, y] = [index % width, Math.floor(index / width)]

    return x >= left && x < left + areaWidth && y >= top && y < top + areaHeight ? RED : WHITE
  })

  return { width, height, data: Uint8Array.from(pixels.flat()) }
}

function changeOf(width: number, height: number, area: Box): PictureStep {
  return {
    kind: "picture",
    id: "button--primary",
    state: "changed",
    mode: "dark-desktop",
    modes: ["light-desktop", "dark-desktop"],
    before: paint(width, height, [0, 0, 0, 0]),
    after: paint(width, height, area),
    difference: null,
    areas: [area],
    share: 0.02,
    sizeChanged: false,
    files: ["pictures/before.png", "pictures/after.png"],
    note: "Two captures of this story disagreed, so the difference may not be yours."
  }
}

const issues: IssuesStep = {
  kind: "issues",
  id: "button--primary",
  modes: ["light-desktop"],
  picture: paint(300, 200, [0, 0, 0, 0]),
  files: [],
  issues: Array.from({ length: 9 }, (_issue, index) => ({
    title: `Issue ${index + 1}`,
    rule: "color-contrast",
    standard: "1.4.3 AA",
    impact: "minor",
    html: "<button>",
    elements: 1,
    boxes: [[10, 10, 50, 20]],
    onlyIn: null
  }))
}

function viewOf(step: ReviewView["step"], changes: Partial<ReviewView> = {}): ReviewView {
  return {
    title: "Refresh buttons",
    position: 0,
    decisions: [null, null],
    step,
    showsDifference: false,
    firstIssue: 0,
    problem: null,
    offer: "keys",
    reasons: ["Fix is planned"],
    ...changes
  }
}

const blocks = otherTerminals.blocks

it.each([
  ["a tall page", 300, 700],
  ["a very tall page", 400, 5000]
])("always shows what changed at the end of %s", (_name, width, height) => {
  const step = changeOf(width, height, [100, height - 60, 80, 40])

  const text = drawReview(viewOf(step), { ...blocks, rows: 30 })
  // Blocks say the color of each pixel in text. Red that is mixed with white has as much green as blue.
  const reds = [...text.matchAll(/8;2;255;(\d+);\1[;m]/g)].map(([, white]) => Number(white))

  expect(Math.min(...reds)).toBeLessThan(200)
})

it.each([12, 14, 18, 24, 40])("never has more lines than a window with %i rows, and always shows the keys", (rows) => {
  for (const step of [changeOf(400, 900, [0, 0, 400, 800]), issues]) {
    for (const terminal of [
      blocks,
      { ...otherTerminals.narrow, pictures: "blocks" as const },
      otherTerminals.noColor
    ]) {
      const lines = drawReview(viewOf(step), { ...terminal, rows }).split("\n")

      expect(lines.length).toBeLessThanOrEqual(rows)
      expect(stripVTControlCharacters(lines.at(-1)!)).toContain("Reject")
    }
  }
})

it.each([8, 10, 12, 14])("shows every reason to ignore an issue in a narrow window with %i rows", (rows) => {
  const reasons = ["Fix is planned", "Not a real issue", "Only used in Storybook"]
  const view = viewOf(issues, { offer: "reasons", reasons })

  for (const terminal of [otherTerminals.narrow, { ...otherTerminals.noColor, columns: 40 }]) {
    const text = stripVTControlCharacters(drawReview(view, { ...terminal, columns: 40, rows }))

    expect(text.split("\n").length).toBeLessThanOrEqual(rows)

    for (const choice of [...reasons, "Back"]) {
      expect(text).toContain(choice)
    }
  }
})

it("counts the issues that don't fit, and shows each of them in turn", () => {
  const seen = Array.from({ length: 9 }, (_issue, firstIssue) => {
    const text = stripVTControlCharacters(drawReview(viewOf(issues, { firstIssue }), { ...blocks, rows: 24 }))
    const shown = text.match(/Issue \d/g) ?? []
    const after = 9 - firstIssue - shown.length

    expect(text.includes(`${firstIssue} before`)).toBe(firstIssue > 0)
    expect(text.includes(`${after} more`)).toBe(after > 0)

    return shown[0]
  })

  expect(seen).toEqual(issues.issues.map(({ title }) => title))
})

it("shows every issue when all of them fit, whatever was pressed before", () => {
  expect(drawReview(viewOf(issues, { firstIssue: 3 }), { ...blocks, rows: 60 })).toContain("Issue 1")
})

it("offers the difference only where people can see it", () => {
  const step = { ...changeOf(100, 60, [0, 0, 10, 10]), difference: paint(100, 60, [0, 0, 10, 10]) }

  expect(drawReview(viewOf(step), fullTerminal)).toContain("Difference")
  expect(drawReview(viewOf(step), otherTerminals.noColor)).not.toContain("Difference")
})

it("puts every key that doesn't fit behind the question mark", () => {
  const step = changeOf(100, 60, [0, 0, 10, 10])
  const first = stripVTControlCharacters(drawReview(viewOf(step), otherTerminals.narrow))
  const more = stripVTControlCharacters(drawReview(viewOf(step, { offer: "more" }), otherTerminals.narrow))

  for (const key of ["Approve", "Reject", "Open", "Back", "Next", "Stop"]) {
    expect(`${first}\n${more}`).toContain(key)
  }

  expect(first).not.toContain("Stop")
})
