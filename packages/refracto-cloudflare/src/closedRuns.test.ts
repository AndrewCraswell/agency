import type { BranchPullRequest } from "@better-apps/refracto/contracts/branchPullRequest"
import type { RunRecord } from "@better-apps/refracto/contracts/runRecord"
import { joinRun, sliceRun } from "@better-apps/refracto/slicedRun"
import { afterEach, beforeEach, expect, it, vi } from "vite-plus/test"
import { closedRuns, type OpenRun } from "./closedRuns.ts"
import { accountAt } from "./fixtures/accounts.ts"
import { run } from "./fixtures/shopRun.ts"

const ada = { id: "ada", name: "Ada", email: "ada@example.com", accounts: accountAt("forge.example", "ada", "token") }

const waiting: OpenRun = {
  id: "buttons-1",
  branch: "buttons",
  commit: "abc",
  startedAt: "2026-01-01T10:00:00.000Z",
  isClosed: false,
  pullRequest: 7,
  title: "Rounder buttons"
}

const OPEN: BranchPullRequest = { number: 7, title: "Rounder buttons", isOpen: true, closedAt: null, commit: "abc" }
const MERGED: BranchPullRequest = { ...OPEN, isOpen: false, closedAt: "2026-01-01T12:00:00Z", commit: "def" }

let pullRequests: Map<string, BranchPullRequest>
let saved: Map<string, RunRecord>
let asked: (readonly string[])[]
let changes: number
let isGone: boolean
let closed: ReturnType<typeof closedRuns>

beforeEach(() => {
  vi.useFakeTimers()
  pullRequests = new Map()
  saved = new Map()
  asked = []
  changes = 0
  isGone = false

  closed = closedRuns({
    repository: "ada/shop",
    host: {
      name: "Forge",
      address: "forge.example",
      async findPullRequests(_token, _repository, branches) {
        asked.push(branches)

        if (isGone) {
          throw new Error("Forge isn’t answering.")
        }

        return pullRequests
      }
    },
    runs: {
      async updateRun(id, change) {
        const changed = await joinRun(await change(sliceRun(saved.get(id) ?? { ...run, id })))
        saved.set(id, changed)

        return sliceRun(changed)
      }
    },
    onChange: async () => void (changes += 1)
  })
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

it("closes the runs of all branches whose pull request ended, and counts that as one change", async () => {
  pullRequests = new Map([
    ["buttons", MERGED],
    ["cards", MERGED],
    ["menus", OPEN]
  ])

  const others = ["cards", "menus", "without-one"].map((branch) => ({ ...waiting, id: `${branch}-1`, branch }))

  expect(await closed.correct(ada, [waiting, ...others])).toBe(true)
  expect([...saved].map(([id, { isClosed }]) => [id, isClosed])).toEqual([
    ["buttons-1", true],
    ["cards-1", true]
  ])
  expect(asked).toEqual([["buttons", "cards", "menus", "without-one"]])
  expect(changes).toBe(1)
})

it("lets a run wait again when its pull request is open again", async () => {
  pullRequests = new Map([["buttons", OPEN]])

  expect(await closed.correct(ada, [{ ...waiting, isClosed: true }])).toBe(true)
  expect(saved.get("buttons-1")).toMatchObject({ isClosed: false })
})

it("keeps a run waiting when its branch went on after the pull request", async () => {
  pullRequests = new Map([["buttons", MERGED]])

  expect(await closed.correct(ada, [{ ...waiting, startedAt: "2026-01-01T13:00:00.000Z" }])).toBe(false)
  expect(await closed.correct(ada, [{ ...waiting, startedAt: "2026-01-01T13:00:00.000Z", commit: "def" }])).toBe(true)
})

it("follows the title of the pull request, but not of another one from the same branch", async () => {
  const pullRequest = { number: 7, url: "https://forge.example/7", title: "Round buttons" }
  saved.set("buttons-1", { ...run, id: "buttons-1", pullRequest })
  saved.set("buttons-0", {
    ...run,
    id: "buttons-0",
    pullRequest: { ...pullRequest, number: 3, title: "Try round buttons" }
  })
  pullRequests = new Map([["buttons", { ...OPEN, title: "Round every button" }]])
  const earlier = { ...waiting, id: "buttons-0", pullRequest: 3, title: "Try round buttons" }

  expect(await closed.correct(ada, [{ ...waiting, title: "Round buttons" }, earlier])).toBe(true)
  expect(saved.get("buttons-1")).toMatchObject({
    isClosed: false,
    pullRequest: { number: 7, title: "Round every button" }
  })
  expect(saved.get("buttons-0")).toMatchObject({ pullRequest: { number: 3, title: "Try round buttons" } })
})

it("never asks about main", async () => {
  expect(await closed.correct(ada, [{ ...waiting, branch: "main" }])).toBe(false)
  expect(asked).toEqual([])
})

it("asks about a branch at most once a minute", async () => {
  pullRequests = new Map([["buttons", OPEN]])
  await closed.correct(ada, [waiting])
  pullRequests = new Map([["buttons", MERGED]])

  expect(await closed.correct(ada, [waiting])).toBe(false)
  vi.advanceTimersByTime(60_000)
  expect(await closed.correct(ada, [waiting])).toBe(true)
  expect(asked).toHaveLength(2)
})

it("leaves every run as it is without an answer, and without an account to ask with", async () => {
  vi.spyOn(console, "error").mockReturnValue()
  pullRequests = new Map([["buttons", MERGED]])

  expect(await closed.correct({ ...ada, accounts: new Map() }, [waiting])).toBe(false)
  expect(asked).toEqual([])

  isGone = true
  expect(await closed.correct(ada, [waiting])).toBe(false)
  expect(saved.size).toBe(0)

  isGone = false
  vi.advanceTimersByTime(60_000)
  expect(await closed.correct(ada, [waiting])).toBe(true)
})
