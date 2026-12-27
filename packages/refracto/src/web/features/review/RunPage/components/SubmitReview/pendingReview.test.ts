import { beforeEach, describe, expect, it, vi } from "vite-plus/test"
import { keepReview, takeReview } from "./pendingReview.ts"

const OWNER = { project: "/projects/shop", runId: "1042", personId: "ada" }
const SUBMISSION = { verdicts: { "button--primary": { light: "approved" as const } }, acceptedIssues: {}, note: "" }
const NOW = 1_800_000_000_000
const MINUTE = 60_000

beforeEach(() => {
  const kept = new Map<string, string>()
  vi.stubGlobal("sessionStorage", {
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => kept.set(key, value),
    removeItem: (key: string) => kept.delete(key)
  })
})

describe("takeReview", () => {
  it("returns the review once", () => {
    keepReview(OWNER, SUBMISSION, NOW)

    expect(takeReview(OWNER, NOW + MINUTE)).toMatchObject(SUBMISSION)
    expect(takeReview(OWNER, NOW + MINUTE)).toBeNull()
  })

  it.each([
    { name: "another person", owner: { ...OWNER, personId: "bob" } },
    { name: "another run", owner: { ...OWNER, runId: "1041" } },
    { name: "a run with the same ID in another project", owner: { ...OWNER, project: "/projects/bank" } }
  ])("keeps it from $name", ({ owner }) => {
    keepReview(OWNER, SUBMISSION, NOW)

    expect(takeReview(owner, NOW + MINUTE)).toBeNull()
  })

  it("forgets it after ten minutes", () => {
    keepReview(OWNER, SUBMISSION, NOW)

    expect(takeReview(OWNER, NOW + 11 * MINUTE)).toBeNull()
  })

  it("ignores what it can’t read", () => {
    sessionStorage.setItem("refracto-pending-review", JSON.stringify({ runId: "1042" }))

    expect(takeReview(OWNER, NOW)).toBeNull()
  })
})
