import { expect, it } from "vite-plus/test"
import type { StoryToReview } from "../contracts/reporter.ts"
import type { RunRecord } from "../contracts/runRecord.ts"
import { startFakeGithub, type FakeComment } from "../fixtures/fakeGithub.ts"
import { createResult, createRun } from "../fixtures/results.ts"
import {
  commentOnPullRequest,
  describeCapturing,
  describeEnd,
  describeReview,
  describeStopped,
  type CommentSubject
} from "./githubComment.ts"

const page = "https://refracto.example.com"
const ownRun = { branch: "buttons", commit: "new" }

const before = "b".repeat(64)
const after = "a".repeat(64)

function story(title: string, name: string, changes: Partial<StoryToReview> = {}): StoryToReview {
  const storyId = `${title}--${name}`.toLowerCase()

  return { storyId, title, name, reasons: ["new"], difference: null, unstable: false, pictures: null, ...changes }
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

const subject: CommentSubject = { ...ownRun, id: "run-1", dashboardUrl: page, hasStorybook: true }

/** Comments on a pull request with the branch `buttons`, whose newest commit is `new`. */
async function openPullRequest(label: string, earlier: FakeComment[] = []) {
  const { api, comments } = await startFakeGithub(label, earlier)

  const write = (text: string, { isOnlyUpdate = false, commit = "new", branch = "buttons" } = {}) =>
    commentOnPullRequest({ branch, commit }, text, { ...api, isOnlyUpdate })

  return {
    api,
    comments,
    write,
    report: async (changes: Partial<RunRecord>, toReview = [story("Button", "Primary")]) => {
      const run = { ...createRun([]), ...changes }
      await write(describeReview({ ...run, dashboardUrl: page, hasStorybook: false }, run, { toReview }), run)
    }
  }
}

it("keeps one comment, from the Storybook to the end of the review", async () => {
  const { comments, write } = await openPullRequest("shop:buttons")
  const openStorybook = `<a href="${page}/storybooks/run-1/"><img src="${page}/comment/storybook.svg"`
  const openReview = `<a href="${page}/runs/run-1"><img src="${page}/comment/review.svg"`
  await write(describeCapturing(subject))

  expect(comments).toHaveLength(1)
  expect(comments[0]?.body).toMatch(/^<!-- refracto -->\n<h3>.* Taking pictures<\/h3>/)
  expect(comments[0]?.body).toContain(openStorybook)

  await write(describeReview(subject, { results: [] }, { toReview: [story("Button", "Primary")] }))
  const [review = ""] = comments.map(({ body }) => body)

  expect(comments).toHaveLength(1)
  expect(review).toContain("1 of 0 stories to review")
  expect(review.indexOf(openReview)).toBeGreaterThan(0)
  expect(review.indexOf(openStorybook)).toBeGreaterThan(review.indexOf(openReview))

  await write(describeEnd(subject, true))

  expect(comments).toHaveLength(1)
  expect(comments[0]?.body).toContain("Nothing to review")
  expect(comments[0]?.body).toContain(openStorybook)
  expect(comments[0]?.body).toContain(`<sub>Commit new, <a href="${page}/runs/run-1">open the run</a></sub>`)

  await write(describeStopped({ ...subject, hasStorybook: false }, "https://github.com/log"))

  expect(comments[0]?.body).toContain("This run didn’t finish")
  expect(comments[0]?.body).toContain('<a href="https://github.com/log">open the log</a>')
  expect(comments[0]?.body).not.toContain("storybook")
})

it("shows the pictures of the first stories, and links each one to its place in the review", async () => {
  const { comments, report } = await openPullRequest("shop:buttons")
  const results = ["a", "a", "b", "c", "d", "e"].map((storyId) => createResult({ storyId }))
  await report({ ...ownRun, id: "run-1", results }, [
    story("Surfaces/Card", "Large", {
      reasons: ["changed", "accessibility"],
      difference: 0.25,
      pictures: { before, after, areas: [[1, 2, 30, 40]] }
    }),
    story("Card", "Gone", { reasons: ["removed"] }),
    story("Menu", "Open", { unstable: true, pictures: { before: null, after, areas: [] } }),
    story("Menu", "Wide", { reasons: ["changed"], difference: 0.001, pictures: { before, after, areas: [] } }),
    story("Menu", "Tall", { reasons: ["changed"], difference: 0.001, pictures: { before, after, areas: [] } })
  ])
  const { body } = comments[0]!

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

it("never hides a failed story", async () => {
  const { comments, report } = await openPullRequest("shop:buttons")
  await report(ownRun, [
    story("Form", "Send", { reasons: ["failed"] }),
    story("Menu", "Open", { pictures: { before: null, after, areas: [] } })
  ])

  expect(comments[0]?.body).toContain("<details open><summary>1 more story</summary>")
  expect(readRows(comments[0]!.body)).toEqual(["Story", "Menu Open | [New]", "[The story]", "Form Send | [Failed]"])
})

it("keeps a long list short, and links to the rest", async () => {
  const { comments, report } = await openPullRequest("shop:buttons")
  await report(
    ownRun,
    Array.from({ length: 30 }, (_value, index) => story("Menu", `Item ${index}`))
  )

  expect(comments[0]?.body).not.toContain("<details")
  expect(readRows(comments[0]!.body)).toHaveLength(21)
  expect(comments[0]?.body).toContain(">10 more</a>")
})

it("shows a story's name as plain text, whatever it contains", async () => {
  const { comments, report } = await openPullRequest("shop:buttons")
  const name = "@ada | <img src=x> [a](http://b) `**#7**`\n"
  await report(ownRun, [story("Größe", `${name}${"x".repeat(100)}`)])
  const row = comments[0]!.body.split("\n").find((line) => line.startsWith("<tr>"))!
  const [, shown = ""] = /<b>(.*?)<\/b>/.exec(row) ?? []

  expect(row).toContain("<td>Größe <a")
  expect(shown).toMatch(/^[a-z\d &#;]+$/i)
  expect(shown.replaceAll(/&#(\d+);/g, (_match, code) => String.fromCodePoint(Number(code)))).toBe(
    `${name}${"x".repeat(80 - name.length)}…`
  )
})

it("stays quiet when there is nothing to review, and when a newer commit is there already", async () => {
  const { comments, write } = await openPullRequest("shop:buttons")
  await write("Nothing", { isOnlyUpdate: true })
  await write("Old", { commit: "old" })
  await write("Another branch", { branch: "main" })

  expect(comments).toEqual([])
})

it("finds a fork's pull request, and doesn't take someone else's comment for its own", async () => {
  const others = Array.from({ length: 100 }, (_value, index) => ({
    id: index + 1,
    user: index === 0 ? null : { login: "eve" },
    body: "<!-- refracto -->"
  }))

  const { comments, report } = await openPullRequest("ada:buttons", others)
  await report({ ...ownRun, branch: "ada:buttons" })
  await report({ ...ownRun, branch: "ada:buttons", id: "run-2" })

  expect(comments).toHaveLength(101)
  expect(comments.slice(0, 100).every(({ body }) => body === "<!-- refracto -->")).toBe(true)
  expect(comments[100]?.body).toContain("push them to the fork")
  expect(comments[100]?.body).toContain("run-2")
})

it("says when GitHub refuses", async () => {
  const { api } = await openPullRequest("shop:buttons")

  const comment = commentOnPullRequest(ownRun, "Text", {
    ...api,
    readToken: async () => "expired",
    isOnlyUpdate: false
  })

  await expect(comment).rejects.toThrow("401 (Bad credentials)")
})
