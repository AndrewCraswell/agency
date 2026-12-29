import { describe, expect, it } from "vite-plus/test"
import { gitBaselines } from "../adapters/gitBaselines.ts"
import type { RecordStore } from "../contracts/recordStore.ts"
import type { Decision, RunRecord } from "../contracts/runRecord.ts"
import { memoryBranchFiles } from "../fixtures/memoryBranchFiles.ts"
import { memoryRecords } from "../fixtures/memoryRecords.ts"
import { createResult, createRun } from "../fixtures/results.ts"
import { saveFlakyMark, saveReview, takeReviewBack, type ReviewDecision } from "./decisions.ts"

const folder = ".refracto/baselines"
const ada = { name: "Ada", email: "ada@example.com" }
const ben = { name: "Ben", email: "ben@example.com" }

const decide = (story: string, decision: Decision): ReviewDecision => ({
  key: `${story}/default`,
  part: "image",
  decision
})

const reviewBy = (reviewer: typeof ada, note = "") => ({ reviewer, submittedAt: "2026-01-02T00:00:00.000Z", note })

/** A run on a branch of a repository where the pictures of a card and an icon changed. */
async function prepare() {
  const { commits, files } = memoryBranchFiles()
  const records: RecordStore = { ...memoryRecords(), ...gitBaselines(files, { folder }) }

  const run: RunRecord = {
    ...createRun(
      ["card", "icon"].map((storyId) =>
        createResult({
          key: `${storyId}/default`,
          storyId,
          baseline: { image: "old", violations: {} },
          outcome: {
            status: "captured",
            visual: {
              status: "changed",
              image: "new",
              baseline: "old",
              comparison: { status: "unavailable" },
              unstable: false
            },
            accessibility: { status: "off" },
            content: null
          }
        })
      )
    ),
    branch: "cards"
  }

  await records.saveRun(run)
  await records.updateBaselines(
    run,
    run.results.map(({ key, baseline }) => ({ key, from: null, to: baseline }))
  )

  const readImages = async () => {
    const { entries = {} } = (await records.loadBaselines(run)) ?? {}

    return Object.fromEntries(Object.entries(entries).map(([key, { image }]) => [key.split("/")[0], image]))
  }

  return {
    commits,
    files,
    records,
    run,
    readImages,
    review: (reviewer: typeof ada, ...decisions: readonly ReviewDecision[]) =>
      saveReview(records, run, decisions, reviewBy(reviewer), run),
    takeBack: (reviewer: typeof ada) => takeReviewBack(records, run, reviewer, run)
  }
}

describe("taking a review back", () => {
  it("brings the approved pictures and the open decisions back", async () => {
    const { commits, readImages, review, run, takeBack } = await prepare()
    await review(ada, decide("card", "accepted"), decide("icon", "accepted"))
    expect(await readImages()).toEqual({ card: "new", icon: "new" })

    const restored = await takeBack(ada)

    expect(restored).toEqual({ ...run, decisionCommits: ["commit-2"] })
    expect(await readImages()).toEqual({ card: "old", icon: "old" })
    expect(commits.at(-1)).toBe("cards: Take back 2 approvals in Refracto")
  })

  it("counts everything that one person sent in several steps as one review", async () => {
    const { readImages, review, run, takeBack } = await prepare()
    await review(ada, decide("card", "accepted"))
    await review(ada, decide("icon", "accepted"))

    expect((await takeBack(ada)).results).toEqual(run.results)
    expect(await readImages()).toEqual({ card: "old", icon: "old" })
  })

  it("commits nothing for a review that rejected something", async () => {
    const { commits, review, run, takeBack } = await prepare()
    await review(ada, decide("card", "accepted"), decide("icon", "rejected"))
    const before = commits.length

    expect(await takeBack(ada)).toEqual(run)
    expect(commits).toHaveLength(before)
  })

  it("keeps what someone else decided before", async () => {
    const { readImages, review, takeBack } = await prepare()
    await review(ada, decide("card", "accepted"), decide("icon", "rejected"))
    await review(ben, decide("icon", "accepted"))
    expect(await readImages()).toEqual({ card: "new", icon: "new" })

    const restored = await takeBack(ben)

    expect(restored.review).toEqual(reviewBy(ada))
    expect(restored.results.map(({ decisions }) => decisions.image)).toEqual(["accepted", "rejected"])
    expect(restored.results[0]?.heldApprovals).toEqual(["image"])
    expect(await readImages()).toEqual({ card: "old", icon: "old" })
  })

  it("lets people review again, and take that back too", async () => {
    const { readImages, review, takeBack } = await prepare()
    await review(ada, decide("card", "accepted"), decide("icon", "accepted"))
    await takeBack(ada)
    await review(ada, decide("card", "accepted"), decide("icon", "accepted"))
    expect(await readImages()).toEqual({ card: "new", icon: "new" })

    await takeBack(ada)

    expect(await readImages()).toEqual({ card: "old", icon: "old" })
  })

  it("leaves a flaky mark from after the review alone", async () => {
    const { records, review, run, takeBack } = await prepare()
    await review(ada, decide("card", "accepted"), decide("icon", "accepted"))
    await saveFlakyMark(records, run, { storyIds: ["card"], isFlaky: true }, run)

    expect((await takeBack(ada)).results[0]).toMatchObject({ isFlaky: true, decisions: { image: null } })

    expect((await records.loadBaselines(run))?.entries["card/default"]).toEqual({
      image: "old",
      violations: {},
      flaky: true
    })
  })
})

describe("refusing to take a review back", () => {
  it("only lets the person who sent it do that", async () => {
    const { readImages, review, takeBack } = await prepare()
    await review(ada, decide("card", "accepted"), decide("icon", "accepted"))

    await expect(takeBack(ben)).rejects.toThrow("Ada reviewed this run last")
    expect(await readImages()).toEqual({ card: "new", icon: "new" })
  })

  it("says so when there is no review", async () => {
    const { takeBack } = await prepare()

    await expect(takeBack(ada)).rejects.toThrow("no review that you can take back")
  })

  it("doesn’t bring a picture back once someone approved another one", async () => {
    const { readImages, records, review, run, takeBack } = await prepare()
    await review(ada, decide("card", "accepted"), decide("icon", "accepted"))
    const approved = { image: "new", violations: {} }
    await records.updateBaselines(run, [{ key: "icon/default", from: approved, to: { ...approved, image: "newest" } }])

    await expect(takeBack(ada)).rejects.toThrow("Someone changed what is approved for icon/default after your review")

    expect(await readImages()).toEqual({ card: "new", icon: "newest" })
    expect((await records.loadRun(run.id))?.review).toEqual(reviewBy(ada))
  })

  it("doesn’t change a branch that someone else has committed to since", async () => {
    const { files, readImages, records, review, run, takeBack } = await prepare()
    await review(ada, decide("card", "accepted"), decide("icon", "accepted"))
    await files.commit({ branch: "cards", path: "src/card.ts", text: "", message: "Fix the card", replaces: null })

    await expect(takeBack(ada)).rejects.toThrow("The branch cards has changed since your review")

    expect(await readImages()).toEqual({ card: "new", icon: "new" })
    expect((await records.loadRun(run.id))?.review).toEqual(reviewBy(ada))
  })
})
