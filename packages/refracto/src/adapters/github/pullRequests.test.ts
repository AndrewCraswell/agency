import { expect, it } from "vite-plus/test"
import { testPullRequests } from "../../contract-tests/pullRequestsContract.ts"
import { startFakeGithub } from "../../fixtures/fakeGithub.ts"
import { describeCapturing } from "../reviewComment.ts"
import { githubPullRequests } from "./pullRequests.ts"

const change = { branch: "buttons", commit: "new" }

const content = describeCapturing({
  ...change,
  id: "run-1",
  dashboardUrl: "https://refracto.example.com",
  hasStorybook: true
})

testPullRequests("githubPullRequests", async (branch) => {
  const { api, comments, statuses } = await startFakeGithub(branch.includes(":") ? branch : `shop:${branch}`)

  return {
    pullRequests: githubPullRequests(api),
    readComments: () => comments.map(({ body }) => body),
    readStatuses: () => statuses
  }
})

it("gives each project of a repository a comment and statuses of its own", async () => {
  const { api, comments, statuses } = await startFakeGithub("shop:buttons")
  const only = githubPullRequests(api)
  const first = githubPullRequests({ ...api, folder: "apps/shop" })
  const second = githubPullRequests({ ...api, folder: "apps/shop-admin" })

  const status = {
    name: "Refracto dashboard",
    state: "success",
    description: "Done",
    url: content.dashboardUrl
  } as const

  for (const pullRequests of [only, first, second, only, first, second]) {
    await pullRequests.comment(change, content, { isOnlyUpdate: false })
    await pullRequests.showStatus("new", status)
  }

  expect(comments).toHaveLength(3)
  expect(Object.keys(statuses)).toEqual([
    "Refracto dashboard",
    "Refracto dashboard (apps/shop)",
    "Refracto dashboard (apps/shop-admin)"
  ])
})

it("doesn't take someone else's comment for its own", async () => {
  const others = Array.from({ length: 100 }, (_value, index) => ({
    id: index + 1,
    user: index === 0 ? null : { login: "eve" },
    body: "<!-- refracto -->"
  }))

  const { api, comments } = await startFakeGithub("shop:buttons", others)
  const pullRequests = githubPullRequests(api)
  await pullRequests.comment(change, content, { isOnlyUpdate: false })
  await pullRequests.comment(change, { ...content, title: "Nothing to review" }, { isOnlyUpdate: false })

  expect(comments).toHaveLength(101)
  expect(comments.slice(0, 100).every(({ body }) => body === "<!-- refracto -->")).toBe(true)
  expect(comments[100]?.body).toContain("Nothing to review")
})

it("says when GitHub refuses", async () => {
  const { api } = await startFakeGithub("shop:buttons")
  const pullRequests = githubPullRequests({ ...api, readToken: async () => "expired" })

  await expect(pullRequests.comment(change, content, { isOnlyUpdate: false })).rejects.toThrow("401 (Bad credentials)")
})
