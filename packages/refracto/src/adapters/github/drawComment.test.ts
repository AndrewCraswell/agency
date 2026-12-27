import { expect, it } from "vite-plus/test"
import type { StoryToReview } from "../../contracts/reporter.ts"
import { createResult } from "../../fixtures/results.ts"
import {
  describeCapturing,
  describeEnd,
  describeReview,
  describeStopped,
  type CommentSubject
} from "../reviewComment.ts"
import { drawComment } from "./drawComment.ts"

const page = "https://refracto.example.com"

const subject: CommentSubject = {
  id: "run-1",
  branch: "buttons",
  commit: "new",
  dashboardUrl: page,
  hasStorybook: true
}

const before = "b".repeat(64)
const after = "a".repeat(64)

function story(title: string, name: string, changes: Partial<StoryToReview> = {}): StoryToReview {
  const storyId = `${title}--${name}`.toLowerCase()

  return { storyId, title, name, reasons: ["new"], difference: null, unstable: false, pictures: null, ...changes }
}

function drawReview(toReview: StoryToReview[], storyIds: string[] = []): string {
  const results = storyIds.map((storyId) => createResult({ storyId }))

  return drawComment(describeReview(subject, { results }, { toReview }))
}

/** The comment's rows, with images as their labels and without other tags. */
function readRows(comment: string): string[] {
  return comment
    .split("\n")
    .filter((line) => line.startsWith("<tr>"))
    .map((line) =>
      line
        .replaceAll(/<img [^>]*alt="([^"]*)">/g, "[$1]")
        .replaceAll("</td><td", "</td> | <td")
        .replaceAll("</th><th", "</th> | <th")
        .replaceAll(/<[^>]+>/g, "")
    )
}

it("leads to the Storybook and to the run", () => {
  const openStorybook = `<a href="${page}/storybooks/run-1/"><img src="${page}/comment/storybook.svg"`
  const openReview = `<a href="${page}/runs/run-1"><img src="${page}/comment/review.svg"`
  const capturing = drawComment(describeCapturing(subject))

  expect(capturing).toMatch(/^<h3>.* Taking pictures<\/h3>/)
  expect(capturing).toContain(openStorybook)

  const review = drawReview([story("Button", "Primary")])

  expect(review).toContain("1 of 0 stories to review")
  expect(review.indexOf(openReview)).toBeGreaterThan(0)
  expect(review.indexOf(openStorybook)).toBeGreaterThan(review.indexOf(openReview))

  const end = drawComment(describeEnd(subject, true))

  expect(end).toContain("Nothing to review")
  expect(end).toContain(openStorybook)
  expect(end).toContain(`<sub>Commit new, <a href="${page}/runs/run-1">open the run</a></sub>`)

  const stopped = drawComment(describeStopped({ ...subject, hasStorybook: false }, "https://github.com/log"))

  expect(stopped).toContain("This run didn’t finish")
  expect(stopped).toContain('<a href="https://github.com/log">open the log</a>')
  expect(stopped).not.toContain("storybook")
})

it("shows the pictures of the first stories, and links each one to its place in the review", () => {
  const body = drawReview(
    [
      story("Surfaces/Card", "Large", {
        reasons: ["changed", "accessibility"],
        difference: 0.25,
        pictures: { before, after, areas: [[1, 2, 30, 40]] }
      }),
      story("Card", "Gone", { reasons: ["removed"] }),
      story("Menu", "Open", { unstable: true, pictures: { before: null, after, areas: [] } }),
      story("Menu", "Wide", { reasons: ["changed"], difference: 0.001, pictures: { before, after, areas: [] } }),
      story("Menu", "Tall", { reasons: ["changed"], difference: 0.001, pictures: { before, after, areas: [] } })
    ],
    ["a", "a", "b", "c", "d", "e"]
  )

  expect(body).toContain("5 of 5 stories to review")
  expect(readRows(body)).toEqual([
    "Before | After",
    "Card Large | [Changed][Accessibility]25.00%",
    "[Before] | [After]",
    "Menu Open | [New][Flaky]",
    "[The story]",
    "Menu Wide | [Changed]0.10%",
    "[Before] | [After]",
    "Card Gone | [Removed]",
    "Menu Tall | [Changed]0.10%"
  ])
  expect(body).toContain("<details><summary>2 more stories</summary>")
  expect(body).toContain(`Card <a href="${page}/runs/run-1/surfaces%2Fcard--large"><b>Large</b></a>`)
  expect(body).toContain(
    `<a href="${page}/runs/run-1/surfaces%2Fcard--large"><img src="${page}/comment/pictures/${before}.svg?areas=1-2-30-40"`
  )
})

it("never hides a failed story", () => {
  const body = drawReview([
    story("Form", "Send", { reasons: ["failed"] }),
    story("Menu", "Open", { pictures: { before: null, after, areas: [] } })
  ])

  expect(body).toContain("<details open><summary>1 more story</summary>")
  expect(readRows(body)).toEqual(["Story", "Menu Open | [New]", "[The story]", "Form Send | [Failed]"])
})

it("keeps a long list short, and links to the rest", () => {
  const body = drawReview(Array.from({ length: 30 }, (_value, index) => story("Menu", `Item ${index}`)))

  expect(body).not.toContain("<details")
  expect(readRows(body)).toHaveLength(21)
  expect(body).toContain(">10 more</a>")
})

it("shows a story's name as plain text, whatever it contains", () => {
  const name = "@ada | <img src=x> [a](http://b) `**#7**`\n"
  const body = drawReview([story("Größe", `${name}${"x".repeat(100)}`)])
  const row = body.split("\n").find((line) => line.startsWith("<tr>"))!
  const [, shown = ""] = /<b>(.*?)<\/b>/.exec(row) ?? []

  expect(row).toContain("<td>Größe <a")
  expect(shown).toMatch(/^[a-z\d &#;]+$/i)
  expect(shown.replaceAll(/&#(\d+);/g, (_match, code) => String.fromCodePoint(Number(code)))).toBe(
    `${name}${"x".repeat(80 - name.length)}…`
  )
})

it("says how to approve a fork's changes", () => {
  const review = describeReview({ ...subject, branch: "ada:buttons" }, { results: [] }, { toReview: [] })

  expect(drawComment(review)).toContain("push them to the fork")
})
