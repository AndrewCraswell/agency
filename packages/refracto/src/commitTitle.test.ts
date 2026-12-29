import { expect, it } from "vite-plus/test"
import { readCommitTitle } from "./commitTitle.ts"

const MERGE = "Merge pull request #215 from ada/buttons"

it.each([
  ["the first line", "Bigger buttons\n\nMuch bigger.", "Bigger buttons"],
  ["a merged pull request's title", `${MERGE}\n\nBigger buttons\n\nMuch bigger.`, "Bigger buttons"],
  ["the title when git indents the message", `    ${MERGE}\n    \n    Bigger buttons\n`, "Bigger buttons"],
  ["the title when lines end as on Windows", `${MERGE}\r\n\r\nBigger buttons\r\n`, "Bigger buttons"],
  ["the first line of a merge without a title", MERGE, MERGE],
  ["the first line when it only starts like a merge", `${MERGE} again\n\nMore.`, `${MERGE} again`],
  [
    "the first line of a merged branch",
    "Merge branch 'main' into buttons\n\nMore.",
    "Merge branch 'main' into buttons"
  ],
  ["nothing in an empty message", "\n", null]
])("reads %s", (_name, message, title) => {
  expect(readCommitTitle(message)).toBe(title)
})
