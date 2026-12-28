import { stripVTControlCharacters } from "node:util"
import { expect, it } from "vite-plus/test"
import { describeRefracto } from "./describeRefracto.ts"
import { INTRO_WIDTH } from "./screens/drawIntro.ts"

const LINE = "Visual regression testing for Storybook"
const terminal = { isTTY: true, columns: INTRO_WIDTH, getColorDepth: () => 24 }

it("opens with the logo, which fits into the terminal", async () => {
  const lines = stripVTControlCharacters(await describeRefracto(terminal)).split("\n")

  expect(lines.join("\n")).toContain("Visual tests for Storybook")
  expect(Math.max(...lines.map((line) => line.length))).toBe(INTRO_WIDTH)
})

it("opens with one line where the logo would break or lose its colors", async () => {
  expect(await describeRefracto({ ...terminal, columns: INTRO_WIDTH - 1 })).toBe(LINE)
  expect(await describeRefracto({ ...terminal, getColorDepth: () => 4 })).toBe(LINE)
  expect(await describeRefracto({ ...terminal, isTTY: false })).toBe(LINE)
})
