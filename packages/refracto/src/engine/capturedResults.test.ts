import { expect, it } from "vite-plus/test"
import { createResult } from "../fixtures/results.ts"
import { captureResults } from "./capturedResults.ts"

it("replays out-of-order results without splitting a story's modes or applying the review filter to the cache", () => {
  const results = captureResults()

  try {
    for (let i = 250; i >= 0; i--) {
      const storyId = String(Math.min(249, i)).padStart(3, "0")
      const mode = i === 250 ? "wide" : "default"
      results.keep(createResult({ key: storyId + "/" + mode, storyId, mode, name: "a".repeat(1000) }))
    }

    results.keep(createResult({ key: "last/default", storyId: "last" }))
    const { compared, batches } = results.sort((result) => ({ ...result, durationMs: 42 }))
    const pages = [...batches((result) => ({ ...result, name: "filtered" }))]
    expect(pages.map((page) => page.length)).toEqual([251, 1])
    expect(pages[0]?.slice(-2).map((result) => result.key)).toEqual(["249/default", "249/wide"])
    expect(pages[0]?.[0]).toMatchObject({ name: "filtered", durationMs: 42 })
    expect(compared().next().value).toMatchObject({ key: "000/default", name: "a".repeat(1000), durationMs: 42 })
  } finally {
    results.close()
  }
})
