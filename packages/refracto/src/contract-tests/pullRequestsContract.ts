import { describe, expect, it } from "vite-plus/test"
import type { PullRequests, ReviewComment } from "../contracts/pullRequests.ts"

export interface TestedPullRequests {
  pullRequests: PullRequests
  /** Returns what Refracto's comments say. */
  readComments: () => readonly string[]
  /** Returns the newest state and description of each status by its name, such as "pending, Taking pictures". */
  readStatuses: () => Readonly<Record<string, string>>
}

const change = { branch: "buttons", commit: "new" }

function createComment(content: Partial<ReviewComment> = {}): ReviewComment {
  return {
    dashboardUrl: "https://refracto.example.com",
    state: "capturing",
    title: "Taking pictures",
    commit: "new",
    stories: null,
    link: { label: "Open the run", url: "https://refracto.example.com/runs/1" },
    storybookUrl: null,
    pictured: [],
    listed: [],
    more: null,
    canFoldList: true,
    note: null,
    ...content
  }
}

/**
 * Checks the promises that every host's pull requests make. `open` returns a repository with one open pull request, which
 * comes from the given branch and whose newest commit is `new`.
 */
export function testPullRequests(name: string, open: (branch: string) => Promise<TestedPullRequests>): void {
  describe(`${name} as pull requests`, () => {
    it("keeps one comment and changes it", async () => {
      const { pullRequests, readComments } = await open(change.branch)
      await pullRequests.comment(change, createComment({ title: "Taking pictures" }), { isOnlyUpdate: false })
      await pullRequests.comment(change, createComment({ title: "Nothing to review" }), { isOnlyUpdate: true })

      expect(readComments()).toEqual([expect.stringContaining("Nothing to review")])
    })

    it("stays quiet when there is nothing to change, and when a newer commit is there already", async () => {
      const { pullRequests, readComments } = await open(change.branch)
      await pullRequests.comment(change, createComment(), { isOnlyUpdate: true })
      await pullRequests.comment({ ...change, commit: "old" }, createComment(), { isOnlyUpdate: false })
      await pullRequests.comment({ ...change, branch: "main" }, createComment(), { isOnlyUpdate: false })

      expect(readComments()).toEqual([])
    })

    it("knows the pull request of its newest commit only", async () => {
      const { pullRequests } = await open(change.branch)

      expect(await pullRequests.find(change)).toEqual({
        number: expect.any(Number),
        title: expect.any(String),
        url: expect.stringMatching(/^http/)
      })
      expect(await pullRequests.find({ ...change, commit: "old" })).toBeNull()
      expect(await pullRequests.find({ ...change, branch: "main" })).toBeNull()
    })

    it("finds a fork's pull request", async () => {
      const { pullRequests, readComments } = await open("ada:buttons")
      await pullRequests.comment({ ...change, branch: "ada:buttons" }, createComment(), { isOnlyUpdate: false })

      expect(readComments()).toHaveLength(1)
    })

    it("says everything, with the names of stories as plain text", async () => {
      const { pullRequests, readComments } = await open(change.branch)
      const place = { url: "https://refracto.example.com/runs/1", difference: "25.00%" }

      await pullRequests.comment(
        change,
        createComment({
          state: "review",
          title: "2 of 5 stories to review",
          stories: { toReview: 2, total: 5 },
          link: { label: "Open the review", url: "https://refracto.example.com/runs/2" },
          storybookUrl: "https://refracto.example.com/storybooks/4/",
          pictured: [
            {
              ...place,
              component: "Card",
              name: "Large",
              tags: [{ name: "changed", label: "Changed" }],
              before: "https://refracto.example.com/before.svg",
              after: "https://refracto.example.com/after.svg"
            }
          ],
          listed: [{ ...place, component: "@ada", name: "<img src=x> [a](http://b)", tags: [] }],
          more: { count: 7, url: "https://refracto.example.com/runs/3" },
          note: "This comes from a fork."
        }),
        { isOnlyUpdate: false }
      )

      const [text = ""] = readComments()

      for (const part of ["2 of 5 stories", "Card", "Large", "Changed", "25.00%", "before.svg", "after.svg"]) {
        expect(text).toContain(part)
      }

      for (const part of [
        "7 more",
        "runs/1",
        "runs/2",
        "runs/3",
        "storybooks/4",
        "Open the review",
        "a fork.",
        "new"
      ]) {
        expect(text).toContain(part)
      }

      for (const part of ["@ada", "<img src=x>", "](http://b"]) {
        expect(text).not.toContain(part)
      }
    })

    it("replaces a status with the same name", async () => {
      const { pullRequests, readStatuses } = await open(change.branch)
      const status = { name: "Refracto dashboard", state: "pending", description: "Taking pictures" } as const
      const url = "https://refracto.example.com/runs/1"
      await pullRequests.showStatus("new", { ...status, url })
      await pullRequests.showStatus("new", { ...status, name: "Refracto Storybook", url })
      await pullRequests.showStatus("new", { ...status, state: "success", description: "Nothing to review", url })

      expect(readStatuses()).toEqual({
        "Refracto dashboard": "success, Nothing to review",
        "Refracto Storybook": "pending, Taking pictures"
      })
    })
  })
}
