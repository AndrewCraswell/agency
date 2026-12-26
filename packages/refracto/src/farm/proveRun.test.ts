import { afterEach, beforeEach, expect, it, vi } from "vite-plus/test"
import { proveRun } from "./proveRun.ts"

const github = {
  GITHUB_ACTIONS: "true",
  ACTIONS_ID_TOKEN_REQUEST_URL: "https://github.example.com/token",
  ACTIONS_ID_TOKEN_REQUEST_TOKEN: "secret"
}

const askGitHub = vi.fn<() => Promise<Response>>()

beforeEach(() => {
  let asked = 0
  askGitHub.mockReset()
  askGitHub.mockImplementation(async () => Response.json({ value: `proof ${(asked += 1)}` }))
  vi.stubGlobal("fetch", askGitHub)
  vi.useFakeTimers({ toFake: ["Date"] })
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

it("uses one proof until it gets old, and then one new one for all requests", async () => {
  const prove = proveRun("https://farm.example.com", github)

  expect(await Promise.all([prove(), prove()])).toEqual(["proof 1", "proof 1"])

  vi.advanceTimersByTime(3 * 60_000)

  expect(await prove()).toBe("proof 1")

  vi.advanceTimersByTime(90_000)

  expect(await Promise.all([prove(), prove()])).toEqual(["proof 2", "proof 2"])
})

it("asks again after GitHub didn't answer", async () => {
  askGitHub.mockResolvedValueOnce(new Response(null, { status: 503 }))
  const prove = proveRun("https://farm.example.com", github)

  await expect(prove()).rejects.toThrow("503")
  expect(await prove()).toBe("proof 1")
})

it("says what is missing", async () => {
  await expect(proveRun("https://farm.example.com", {})()).rejects.toThrow("The farm needs a key.")
  await expect(proveRun("https://farm.example.com", { GITHUB_ACTIONS: "true" })()).rejects.toThrow("id-token: write")
})
