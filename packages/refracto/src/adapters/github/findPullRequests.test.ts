import { json } from "node:stream/consumers"
import { expect, it } from "vite-plus/test"
import { z } from "zod"
import { startHost } from "../../fixtures/startHost.ts"
import { findGithubPullRequests } from "./findPullRequests.ts"

const requestSchema = z.object({ variables: z.record(z.string(), z.string()) })

interface FakePullRequest {
  state: "CLOSED" | "MERGED" | "OPEN"
  commit: string
  owner?: string | null
}

const EARLIER = "2026-01-02T00:00:00Z"

/** Stands in for GitHub, with these pull requests by the name of their branch, the newest first. */
async function openGithub(pullRequests: Record<string, FakePullRequest[]>) {
  const requests: string[] = []

  const apiUrl = await startHost(async (request) => {
    requests.push(request.url ?? "")
    const { variables } = requestSchema.parse(await json(request))

    const lists = Object.entries(variables).flatMap(([key, name]) => {
      const nodes = (pullRequests[name] ?? []).map(({ state, commit, owner = "Shop" }, index) => ({
        number: index + 1,
        title: `Change ${name}`,
        state,
        closedAt: state === "OPEN" ? null : EARLIER,
        headRefOid: commit,
        headRepositoryOwner: owner && { login: owner }
      }))

      return key.startsWith("head") ? [[key, { nodes }] as const] : []
    })

    return { status: 200, body: JSON.stringify({ data: { repository: Object.fromEntries(lists) } }) }
  })

  const options = { repository: "shop/web", readToken: async () => "token", apiUrl: apiUrl.replace(/\/$/, "") }

  return { requests, find: (...branches: string[]) => findGithubPullRequests(options, branches) }
}

it("finds the pull requests of several branches with one request", async () => {
  const { requests, find } = await openGithub({
    merged: [{ state: "MERGED", commit: "a" }],
    closed: [{ state: "CLOSED", commit: "b" }],
    open: [{ state: "OPEN", commit: "c" }]
  })

  expect(Object.fromEntries(await find("merged", "closed", "open", "without-one"))).toEqual({
    merged: { number: 1, title: "Change merged", isOpen: false, closedAt: EARLIER, commit: "a" },
    closed: { number: 1, title: "Change closed", isOpen: false, closedAt: EARLIER, commit: "b" },
    open: { number: 1, title: "Change open", isOpen: true, closedAt: null, commit: "c" }
  })

  expect(requests).toEqual(["/graphql"])
})

it("takes the open one first, and otherwise the newest", async () => {
  const { find } = await openGithub({
    reopened: [
      { state: "CLOSED", commit: "newer" },
      { state: "OPEN", commit: "older" }
    ],
    twice: [
      { state: "MERGED", commit: "newer" },
      { state: "CLOSED", commit: "older" }
    ]
  })

  expect(Object.fromEntries(await find("reopened", "twice"))).toMatchObject({
    reopened: { isOpen: true, commit: "older" },
    twice: { isOpen: false, commit: "newer" }
  })
})

it("keeps a fork's branch apart from the project's own one of the same name", async () => {
  const { find } = await openGithub({
    buttons: [
      { state: "MERGED", commit: "deleted", owner: null },
      { state: "CLOSED", commit: "fork", owner: "eve" },
      { state: "OPEN", commit: "own" }
    ]
  })

  expect(Object.fromEntries(await find("buttons", "eve:buttons", "bob:buttons"))).toMatchObject({
    buttons: { commit: "own" },
    "eve:buttons": { commit: "fork" }
  })
})

it("asks nothing without a branch", async () => {
  const { requests, find } = await openGithub({})

  expect((await find()).size).toBe(0)
  expect(requests).toEqual([])
})

it("says when GitHub doesn't show the repository", async () => {
  const apiUrl = await startHost(() => ({ status: 200, body: JSON.stringify({ data: { repository: null } }) }))
  const options = { repository: "shop/web", readToken: async () => "token", apiUrl: apiUrl.replace(/\/$/, "") }

  await expect(findGithubPullRequests(options, ["buttons"])).rejects.toThrow(/expected record/)
})
