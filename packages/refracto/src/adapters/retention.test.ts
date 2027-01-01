import { expect, it, vi } from "vite-plus/test"
import type { RunRecord } from "../contracts/runRecord.ts"
import { memoryObjects } from "../fixtures/memoryObjects.ts"
import { createResult, createRun } from "../fixtures/results.ts"
import { RetentionPolicy } from "../retentionPolicy.ts"
import { imagesIn, runsIn } from "./objectStorage.ts"
import { pruneHistory } from "./retention.ts"

const current = "a".repeat(64)
const gone = "b".repeat(64)
const baseline = "c".repeat(64)

const changed = createResult({
  baseline: { image: baseline, violations: {} },
  outcome: {
    status: "captured",
    content: null,
    accessibility: { status: "off" },
    visual: {
      status: "changed",
      image: gone,
      baseline,
      unstable: false,
      comparison: {
        status: "different",
        differentPixels: 1,
        totalPixels: 2,
        areas: [],
        sizeChanged: false
      }
    }
  },
  decisions: { image: "accepted", violations: null }
})

const same = createResult({
  storyId: "other",
  key: "other/default",
  baseline: { image: current, violations: {} },
  outcome: {
    status: "captured",
    content: null,
    accessibility: { status: "off" },
    visual: { status: "unchanged", image: current, unstable: false }
  }
})

function setup() {
  const objects = memoryObjects()
  const records = runsIn(objects)
  const previews = new Set<string>()

  const options: Parameters<typeof pruneHistory>[1] = {
    policy: new RetentionPolicy(),
    now: Date.parse("2026-04-01"),
    baselines: new Set([baseline]),
    isIdle: async () => true,
    pullRequest: async () => ({ state: "open" }),
    hasPreview: async (id) => previews.has(id),
    removePreview: async (_number, id) => {
      previews.delete(id)
    }
  }

  async function save(id: string, number = 7, fields: Partial<RunRecord> = {}) {
    const run = {
      ...createRun([same]),
      id,
      branch: "buttons",
      commit: id,
      pullRequest: { number, title: "Buttons", url: "https://example.com" },
      startedAt: id + "T00:00:00Z",
      ...fields
    }

    await records.started.save({ ...run, isUploadingStorybook: false, hasStopped: false })
    await records.saveRun(run)
    previews.add(id)
  }

  return { objects, records, previews, options, save, prune: () => pruneHistory(objects, options) }
}

it("pins the latest run and latest working preview independently even for a dormant PR", async () => {
  const { records, previews, save, prune } = setup()
  await save("2026-01-01")
  await save("2026-01-02")
  await save("2026-01-03")
  previews.delete("2026-01-03")
  await save("2026-01-04", 8)
  await prune()
  expect(previews).toEqual(new Set(["2026-01-02", "2026-01-04"]))
  expect(await records.listIds(10, { pullRequest: 7 })).toEqual(["2026-01-03", "2026-01-02"])
  expect(await records.started.load("2026-01-01")).toBeNull()
  expect((await records.loadRun("2026-01-03"))?.results[0]?.key).toBe(same.key)
})

it("purges expired changes while shared images, baseline images and reviewer evidence survive", async () => {
  const { objects, records, previews, save, prune } = setup()
  const images = imagesIn(objects)

  for (const hash of [current, gone, baseline]) {
    await images.write(hash, new Uint8Array([1]))
    await images.previews.write(hash, new Uint8Array([2]))
  }

  const reviewer = { name: "Grace", email: "grace@example.com" }
  const review = { reviewer, submittedAt: "2026-01-01", note: "fine" }
  await save("2026-01-01", 7, {
    results: [changed, same],
    review,
    answers: [
      { ...review, personId: "grace", verdict: "approved", decisions: { [changed.key]: { image: "accepted" } } }
    ]
  })
  await save("2026-03-15")
  await save("2026-03-16")
  await prune()
  await prune()
  expect(previews).toEqual(new Set(["2026-03-16"]))
  expect(await records.listIds(10, { branch: "buttons" })).toEqual(["2026-03-16", "2026-03-15"])
  expect(await images.read(current)).not.toBeNull()
  expect(await images.read(baseline)).not.toBeNull()
  expect(await images.read(gone)).toBeNull()
  expect(await images.previews.read(gone)).toBeNull()
  const audit = await objects.read("audit/7/2026-01-01.json")
  expect(JSON.parse(new TextDecoder().decode(audit!.bytes))).toMatchObject({
    author: { name: "Ada Kowalski" },
    commit: "2026-01-01",
    review: { reviewer },
    changes: [
      { key: changed.key, before: baseline, after: gone, reviewers: [{ personId: "grace", decision: "accepted" }] }
    ]
  })
})

it("waits for the exact main commit after merge, then removes even the latest PR run", async () => {
  const { save, prune, records, options, previews } = setup()
  await save("2026-03-31")
  options.pullRequest = async () => ({ state: "merged", closedAt: "2026-03-31T00:00:00Z", commit: "merge" })
  await records.saveRun({ ...createRun([same]), id: "other", commit: "other" })
  await prune()
  expect(previews.size).toBe(0)
  expect(await records.loadRun("2026-03-31")).not.toBeNull()
  await records.saveRun({ ...createRun([same]), id: "main", commit: "merge" })
  await prune()
  expect(await records.loadRun("2026-03-31")).toBeNull()
  expect((await records.loadRun("main"))?.results[0]?.key).toBe(same.key)
})

it("abandons deletion while publishing, on reopening, or if a review changed underneath it", async () => {
  const { save, prune, records, options, previews } = setup()
  await save("2026-03-31")
  options.pullRequest = async () => ({ state: "closed", closedAt: "2026-03-31T00:00:00Z" })
  options.isIdle = async () => false
  await prune()
  expect(previews.size).toBe(1)
  options.isIdle = async () => true
  options.pullRequest = vi
    .fn<typeof options.pullRequest>()
    .mockResolvedValueOnce({ state: "closed", closedAt: "2026-03-31T00:00:00Z" })
    .mockResolvedValue({ state: "open" })
  await prune()
  expect(previews.size).toBe(1)
  options.pullRequest = async () => {
    await save("2026-03-31", 7, { title: "Updated" })

    return { state: "closed", closedAt: "2026-03-31T00:00:00Z" }
  }

  await prune()
  expect(await records.loadRun("2026-03-31")).not.toBeNull()
  options.pullRequest = async () => ({ state: "closed", closedAt: "2026-03-31T00:00:00Z" })
  await prune()
  expect(await records.loadRun("2026-03-31")).toBeNull()
})
