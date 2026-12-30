import path from "node:path"
import { describe, expect, it } from "vite-plus/test"
import { localFiles } from "../adapters/localFiles.ts"
import type {
  AccessibilityResult,
  Decision,
  RunRecord,
  StoryOutcome,
  StoryResult,
  VisualResult
} from "../contracts/runRecord.ts"
import { contrast, createResult, createRun } from "../fixtures/results.ts"
import { createTemporaryFolder } from "../fixtures/temporaryFolder.ts"
import { joinRun } from "../slicedRun.ts"
import { markNewViolations } from "./accessibility.ts"
import {
  applyDecisions,
  checkBranch,
  saveDecisions,
  saveFlakyMark,
  saveReview,
  type ReviewDecision
} from "./decisions.ts"
import { summarizeRun } from "./gate.ts"

const key = "button--primary/default"
const unchanged: VisualResult = { status: "unchanged", image: "old", unstable: false }

const changed: VisualResult = {
  status: "changed",
  image: "new",
  baseline: "old",
  comparison: { status: "unavailable" },
  unstable: false
}

const added: VisualResult = { status: "new", image: "new", previous: null }

function captured(
  visual: VisualResult,
  accepted: Record<string, number> = {},
  strict = false
): Extract<StoryOutcome, { status: "captured" }> {
  const accessibility: AccessibilityResult = {
    status: "checked",
    reused: false,
    strict,
    violations: markNewViolations([contrast], accepted)
  }

  return { status: "captured", visual, accessibility, content: null }
}

const accept = (part: "image" | "failure"): ReviewDecision => ({ key, part, decision: "accepted" })
const reasons = { "color-contrast": "Fix is planned" }
const ignore: ReviewDecision = { key, part: "violations", decision: "accepted", reasons }

describe("accepting results", () => {
  it("updates the image without accepting a new violation", () => {
    const { run, changes } = applyDecisions(createRun([createResult({ outcome: captured(changed) })]), [
      accept("image")
    ])

    expect(changes).toEqual([{ key, from: { image: "old", violations: {} }, to: { image: "new", violations: {} } }])
    expect(summarizeRun(run).passed).toBe(false)
  })

  it("passes once the image is accepted and the violations are ignored, one after the other", () => {
    const first = applyDecisions(createRun([createResult({ outcome: captured(changed) })]), [accept("image")])
    const second = applyDecisions(first.run, [ignore])

    expect(second.changes).toEqual([
      { key, from: { image: "new", violations: {} }, to: { image: "new", violations: { "color-contrast": 2 } } }
    ])
    expect(summarizeRun(second.run).passed).toBe(true)
  })

  it("restores the old baseline when an accepted image is then rejected", () => {
    const first = applyDecisions(createRun([createResult({ outcome: captured(changed) })]), [accept("image")])
    const second = applyDecisions(first.run, [{ key, part: "image", decision: "rejected" }])

    expect(second.changes[0]?.to).toEqual({ image: "old", violations: {} })
  })

  it("deletes the baseline of a removed story", () => {
    const { run, changes } = applyDecisions(createRun([createResult({ outcome: { status: "removed" } })]), [
      accept("image")
    ])

    expect(changes).toEqual([{ key, from: { image: "old", violations: {} }, to: null }])
    expect(summarizeRun(run).passed).toBe(true)
  })

  it("keeps violations accepted in the previous environment when a story moves to a new one", () => {
    const acceptedViolations = { "color-contrast": 2 }
    const result = createResult({ baseline: null, acceptedViolations, outcome: captured(added, acceptedViolations) })
    const { run, changes } = applyDecisions(createRun([result]), [accept("image")])

    expect(changes).toEqual([{ key, from: null, to: { image: "new", violations: { "color-contrast": 2 } } }])
    expect(summarizeRun(run).passed).toBe(true)
  })

  it("keeps those violations when the image is accepted in a run without accessibility checks", () => {
    const outcome: StoryOutcome = {
      status: "captured",
      visual: added,
      accessibility: { status: "off" },
      content: null
    }

    const result = createResult({ baseline: null, acceptedViolations: { "color-contrast": 2 }, outcome })
    const { changes } = applyDecisions(createRun([result]), [accept("image")])

    expect(changes[0]?.to).toEqual({ image: "new", violations: { "color-contrast": 2 } })
  })

  describe("of a story that ignores something", () => {
    const ignoring = (image: string) => ({ areas: [[0, 0, 10, 10]], image }) as const
    const baseline = { image: "old", ignored: ignoring("old-without"), violations: {} }

    const decide = (result: Partial<StoryResult>, ...decisions: ReviewDecision[]) =>
      applyDecisions(createRun([createResult({ baseline, ...result })]), decisions)

    it("approves what the new image ignores together with it", () => {
      const outcome = { ...captured(changed), ignored: ignoring("new-without") }
      const { changes, run } = decide({ outcome }, accept("image"))

      expect(changes).toEqual([
        { key, from: baseline, to: { image: "new", ignored: ignoring("new-without"), violations: {} } }
      ])
      // Taking the approval back restores both.
      expect(applyDecisions(run, [{ key, part: "image", decision: "rejected" }]).changes[0]?.to).toEqual(baseline)
    })

    it("drops it when the new image ignores nothing", () => {
      const { changes } = decide({ outcome: captured(changed) }, accept("image"))

      expect(changes[0]?.to).toEqual({ image: "new", violations: {} })
      expect(changes[0]?.to).not.toHaveProperty("ignored")
    })

    it("leaves it alone when someone accepts only violations, or records a failure", () => {
      const outcome = { ...captured(changed), ignored: ignoring("new-without") }

      const failed: StoryOutcome = {
        status: "failed",
        reason: "play",
        message: "No button.",
        image: null,
        content: null
      }

      expect(decide({ outcome }, ignore).changes[0]?.to).toEqual({
        ...baseline,
        violations: { "color-contrast": 2 }
      })
      expect(decide({ outcome: failed }, accept("failure")).changes[0]?.to).toMatchObject(baseline)
    })
  })

  it("keeps why a violation is ignored until someone rejects it", () => {
    const ignored = applyDecisions(createRun([createResult({ outcome: captured(unchanged) })]), [ignore]).run
    const rejected = applyDecisions(ignored, [{ key, part: "violations", decision: "rejected" }]).run

    expect(ignored.results[0]).toMatchObject({ decisions: { violations: "accepted" }, ignoreReasons: reasons })
    expect(rejected.results[0]).toMatchObject({ decisions: { violations: "rejected" } })
    expect(rejected.results[0]).not.toHaveProperty("ignoreReasons")
  })

  it("ignores decisions that nobody can make", () => {
    const failed = createResult({
      outcome: { status: "failed", reason: "play", message: "No button.", image: null, content: null }
    })

    const strict = createResult({ key: "strict/default", outcome: captured(unchanged, {}, true) })

    const { run, changes } = applyDecisions(createRun([failed, strict]), [
      accept("image"),
      { ...ignore, key: "strict/default" }
    ])

    expect(changes).toEqual([])
    expect(summarizeRun(run)).toMatchObject({ passed: false, failed: 1, accessibilityFailures: 1 })
  })
})

describe("recording failures", () => {
  const failure = { reason: "play", message: "No button." } as const
  const failed = { status: "failed", ...failure, image: null, content: null } as const
  const record: ReviewDecision = { key, part: "failure", decision: "accepted" }

  it("lets the same failure pass, and keeps what was approved before", () => {
    const result = createResult({
      outcome: failed,
      baseline: { image: "old", violations: { label: 1 } },
      acceptedViolations: { label: 1 }
    })

    const { run, changes } = applyDecisions(createRun([result]), [record])

    expect(changes).toEqual([
      {
        key,
        from: { image: "old", violations: { label: 1 } },
        to: { image: "old", violations: { label: 1 }, failure }
      }
    ])
    expect(summarizeRun(run)).toMatchObject({ passed: true, failed: 0, knownFailures: 1 })
  })

  it("records a story that never had a picture, with the violations accepted before a browser upgrade", () => {
    const result = createResult({ outcome: failed, baseline: null, acceptedViolations: { label: 1 } })
    const { changes } = applyDecisions(createRun([result]), [record])

    expect(changes).toEqual([{ key, from: null, to: { image: null, violations: { label: 1 }, failure } }])
  })

  it("replaces a failure that changed", () => {
    const baseline = { image: "old", violations: {}, failure: { reason: "render", message: "No theme." } } as const
    const { changes } = applyDecisions(createRun([createResult({ outcome: failed, baseline })]), [record])

    expect(changes[0]?.to).toEqual({ image: "old", violations: {}, failure })
  })

  it.each([
    ["when the failures are recorded again", captured(unchanged), record, { image: "old", violations: {} }],
    ["when someone approves its new picture", captured(changed), accept("image"), { image: "new", violations: {} }],
    ["when the story is gone too", { status: "removed" }, record, { image: "old", violations: {} }]
  ] satisfies [string, StoryOutcome, ReviewDecision, object][])(
    "takes a story that no longer fails off the list %s",
    (_name, outcome, decision, to) => {
      const baseline = { image: "old", violations: {}, failure }
      const { changes } = applyDecisions(createRun([createResult({ outcome, baseline })]), [decision])

      expect(changes).toEqual([{ key, from: baseline, to }])
    }
  )

  it("deletes a baseline that held only the failure", () => {
    const baseline = { image: null, violations: {}, failure }
    const { changes } = applyDecisions(createRun([createResult({ outcome: captured(added), baseline })]), [record])

    expect(changes).toEqual([{ key, from: baseline, to: null }])
  })

  it("leaves the list alone when someone rejects the new picture", () => {
    const baseline = { image: "old", violations: {}, failure }

    const { changes } = applyDecisions(createRun([createResult({ outcome: captured(changed), baseline })]), [
      { key, part: "image", decision: "rejected" }
    ])

    expect(changes).toEqual([])
  })

  it.each(["cards", "unknown"])("saves nothing for a run from the branch %s", async (branch) => {
    const folder = await createTemporaryFolder()
    const records = localFiles({ baselines: path.join(folder, "baselines"), runs: path.join(folder, "runs") })
    const run = { ...createRun([createResult({ outcome: failed, baseline: null })]), branch }

    await expect(saveDecisions(records, run, [record], run)).rejects.toThrow(/only .* main branch/i)
    expect(await records.loadBaselines(run)).toBeNull()
    expect(await records.loadRun()).toBeNull()
  })
})

it("looks at each decision only once, however many screenshots a run has", () => {
  const keys = Array.from({ length: 50 }, (_, index) => `story-${index}/default`)
  let looks = 0

  const decisions = keys.map((one): ReviewDecision => ({
    get key() {
      looks += 1

      return one
    },
    part: "image",
    decision: "accepted"
  }))

  const run = createRun(keys.map((one) => createResult({ key: one, outcome: captured(changed) })))

  expect(applyDecisions(run, decisions).changes.map((change) => change.key)).toEqual(keys)
  expect(looks).toBe(keys.length)
})

describe("deciding in the terminal after a review with a rejection", () => {
  const review = { reviewer: null, submittedAt: "2026-01-02T00:00:00.000Z", note: "The icon is blurry" }

  const decide = (story: string, decision: Decision): ReviewDecision => ({
    key: `${story}/default`,
    part: "image",
    decision
  })

  /** A project where a review approved the card and rejected the icon, so both still have their old baselines. */
  async function reviewCardAndIcon() {
    const folder = await createTemporaryFolder()
    const records = localFiles({ baselines: path.join(folder, "baselines"), runs: path.join(folder, "runs") })
    const accessibility: AccessibilityResult = { status: "off" }

    const run = createRun(
      ["card", "icon"].map((storyId) =>
        createResult({
          key: `${storyId}/default`,
          storyId,
          outcome: { status: "captured", visual: changed, accessibility, content: null }
        })
      )
    )

    await records.saveRun(run)
    await records.updateBaselines(
      run,
      run.results.map(({ key, baseline }) => ({ key, from: null, to: baseline }))
    )

    const reviewed = await joinRun(
      await saveReview(records, run, [decide("card", "accepted"), decide("icon", "rejected")], review, run)
    )

    const readImages = async () => {
      const { entries = {} } = (await records.loadBaselines(run)) ?? {}

      return Object.fromEntries(Object.entries(entries).map(([key, { image }]) => [key, image]))
    }

    return { records, run: reviewed, readImages }
  }

  it("saves a story that the review had approved, and leaves the rejected one", async () => {
    const { records, run, readImages } = await reviewCardAndIcon()
    expect(await readImages()).toEqual({ "card/default": "old", "icon/default": "old" })

    await saveDecisions(records, run, [decide("card", "accepted")], run)

    expect(await readImages()).toEqual({ "card/default": "new", "icon/default": "old" })
  })

  it("saves the approvals that waited once nothing is rejected any more", async () => {
    const { records, run, readImages } = await reviewCardAndIcon()

    expect(run.results.map(({ heldApprovals }) => heldApprovals)).toEqual([["image"], undefined])

    const released = await joinRun(await saveDecisions(records, run, [decide("icon", "accepted")], run))

    expect(await readImages()).toEqual({ "card/default": "new", "icon/default": "new" })
    expect(released.results.map(({ heldApprovals }) => heldApprovals)).toEqual([undefined, undefined])
  })

  it("saves only the part that was decided when a review holds back both", async () => {
    const folder = await createTemporaryFolder()
    const records = localFiles({ baselines: path.join(folder, "baselines"), runs: path.join(folder, "runs") })

    const accessibility: AccessibilityResult = {
      status: "checked",
      reused: false,
      strict: false,
      violations: [{ ...contrast, isNew: true }]
    }

    const run = createRun(
      ["card", "icon"].map((storyId) =>
        createResult({
          key: `${storyId}/default`,
          storyId,
          baseline: null,
          outcome: { status: "captured", visual: added, accessibility, content: null }
        })
      )
    )

    const ignoreCard = { ...ignore, key: "card/default" }
    const readCard = async () => (await records.loadBaselines(run))?.entries["card/default"]
    await records.saveRun(run)
    await saveReview(records, run, [decide("card", "accepted"), ignoreCard, decide("icon", "rejected")], review, run)

    await saveDecisions(records, run, [decide("card", "rejected")], run)
    expect(await readCard()).toBeUndefined()

    await saveDecisions(records, run, [decide("card", "accepted")], run)
    expect(await readCard()).toEqual({ image: "new", violations: {} })

    await saveDecisions(records, run, [ignoreCard], run)
    expect(await readCard()).toEqual({ image: "new", violations: { "color-contrast": 2 } })
  })

  it("can reject the approved story too, although its baseline never changed", async () => {
    const { records, run, readImages } = await reviewCardAndIcon()

    await saveDecisions(records, run, [decide("card", "rejected")], run)

    expect(await readImages()).toEqual({ "card/default": "old", "icon/default": "old" })
  })

  it("keeps what was decided elsewhere since this run was read", async () => {
    const { records, run } = await reviewCardAndIcon()

    await Promise.all([
      saveDecisions(records, run, [decide("card", "rejected")], run),
      saveDecisions(records, run, [decide("icon", "accepted")], run)
    ])

    const saved = await records.loadRun()
    expect(saved?.results.map(({ storyId, decisions }) => [storyId, decisions.image])).toEqual([
      ["card", "rejected"],
      ["icon", "accepted"]
    ])
  })

  it("refuses an approval when another run has changed the baseline since", async () => {
    const { records, run, readImages } = await reviewCardAndIcon()
    await records.updateBaselines(run, [
      { key: "card/default", from: { image: "old", violations: {} }, to: { image: "newer", violations: {} } }
    ])

    await expect(saveDecisions(records, run, [decide("card", "accepted")], run)).rejects.toThrow(/has changed since/)
    expect(await readImages()).toMatchObject({ "card/default": "newer" })
  })
})

describe("marking a story as flaky", () => {
  const review = { reviewer: null, submittedAt: "2026-01-02T00:00:00.000Z", note: "The icon is blurry" }

  const withoutViolations: StoryOutcome = {
    status: "captured",
    visual: changed,
    accessibility: { status: "off" },
    content: null
  }

  /** A project with a saved run, whose stories have the baselines that the run compared them with. */
  async function startProject(...results: StoryResult[]) {
    const folder = await createTemporaryFolder()
    const records = localFiles({ baselines: path.join(folder, "baselines"), runs: path.join(folder, "runs") })
    const run = createRun(results)
    await records.saveRun(run)
    await records.updateBaselines(
      run,
      results.flatMap(({ key, baseline }) => (baseline ? [{ key, from: null, to: baseline }] : []))
    )

    return {
      records,
      run,
      mark: async (isFlaky: boolean, storyId = "button--primary") =>
        joinRun(await saveFlakyMark(records, run, { storyIds: [storyId], isFlaky }, run)),
      readEntries: async () => (await records.loadBaselines(run))?.entries
    }
  }

  it("saves the mark with the baseline of every mode, and takes it away again", async () => {
    const dark = "button--primary/dark"

    const { mark, readEntries } = await startProject(
      createResult({ outcome: withoutViolations }),
      createResult({ key: dark, mode: "dark" }),
      createResult({ key: "card/default", storyId: "card" })
    )

    expect(summarizeRun(await mark(true))).toMatchObject({ passed: true, flaky: 1, changed: 0 })
    expect(await readEntries()).toEqual({
      [key]: { image: "old", violations: {}, flaky: true },
      [dark]: { image: "old", violations: {}, flaky: true },
      "card/default": { image: "old", violations: {} }
    })

    expect(summarizeRun(await mark(false))).toMatchObject({ passed: false, flaky: 0, changed: 1 })
    expect(await readEntries()).toMatchObject({ [key]: { image: "old", violations: {} } })
    expect(JSON.stringify(await readEntries())).not.toContain("flaky")
  })

  it("keeps the mark when someone accepts its new violations, even in an earlier run that doesn't know it", async () => {
    const { records, run, mark, readEntries } = await startProject(createResult({ outcome: captured(changed) }))
    const earlier = { ...run, id: "run-0" }
    await records.saveRun(earlier)
    const marked = await mark(true)

    expect(summarizeRun(marked)).toMatchObject({ passed: false, toReview: [{ reasons: ["accessibility"] }] })

    await saveDecisions(records, earlier, [ignore], run)
    expect(await readEntries()).toEqual({
      [key]: { image: "old", violations: { "color-contrast": 2 }, flaky: true }
    })
  })

  it("keeps the picture that someone approved in another run since", async () => {
    const { records, run, mark, readEntries } = await startProject(createResult({ outcome: withoutViolations }))
    const other = { ...run, id: "run-2" }
    await records.saveRun(other)
    await saveDecisions(records, other, [accept("image")], run)

    await mark(true)
    expect(await readEntries()).toEqual({ [key]: { image: "new", violations: {}, flaky: true } })

    await mark(false)
    expect(await readEntries()).toEqual({ [key]: { image: "new", violations: {} } })
  })

  it("keeps what the story ignores, whether someone marks it, approves it, or takes the mark away", async () => {
    const ignoring = (image: string) => ({ areas: [[0, 0, 10, 10]], image }) as const

    const { records, run, mark, readEntries } = await startProject(
      createResult({
        baseline: { image: "old", ignored: ignoring("old-without"), violations: {} },
        outcome: { ...withoutViolations, ignored: ignoring("new-without") }
      })
    )

    const marked = await mark(true)
    expect(await readEntries()).toEqual({
      [key]: { image: "old", ignored: ignoring("old-without"), violations: {}, flaky: true }
    })

    await saveDecisions(records, marked, [accept("image")], run)
    expect(await readEntries()).toEqual({
      [key]: { image: "new", ignored: ignoring("new-without"), violations: {}, flaky: true }
    })

    await mark(false)
    expect(await readEntries()).toEqual({
      [key]: { image: "new", ignored: ignoring("new-without"), violations: {} }
    })
  })

  it("keeps what the story ignores when it fails on main too", async () => {
    const ignored = { areas: [[0, 0, 10, 10]], image: "without" } as const
    const failure = { reason: "play", message: "No button." } as const
    const baseline = { image: "old", ignored, violations: {}, failure }

    const { mark, readEntries } = await startProject(
      createResult({ baseline, outcome: { status: "failed", ...failure, image: null, content: null, isKnown: true } })
    )

    await mark(true)
    expect(await readEntries()).toEqual({ [key]: { ...baseline, flaky: true } })

    await mark(false)
    expect(await readEntries()).toEqual({ [key]: baseline })
  })

  it("saves the approvals that waited, when the rejected story turns out to be flaky", async () => {
    const icon = createResult({ key: "icon/default", storyId: "icon", outcome: withoutViolations })
    const { records, run, mark, readEntries } = await startProject(createResult({ outcome: withoutViolations }), icon)
    await saveReview(
      records,
      run,
      [accept("image"), { key: icon.key, part: "image", decision: "rejected" }],
      review,
      run
    )
    expect(await readEntries()).toMatchObject({ [key]: { image: "old" } })

    const marked = await mark(true, "icon")

    expect(summarizeRun(marked).passed).toBe(true)
    expect(await readEntries()).toEqual({
      [key]: { image: "new", violations: {} },
      [icon.key]: { image: "old", violations: {}, flaky: true }
    })
  })

  it("refuses a story that has no approved picture, whether it is captured, fails, or is gone", async () => {
    const failed: StoryOutcome = { status: "failed", reason: "play", message: "No button", image: null, content: null }
    const outcomes: StoryOutcome[] = [captured(added), failed, { status: "removed" }]

    for (const outcome of outcomes) {
      const { records, run, mark, readEntries } = await startProject(createResult({ baseline: null, outcome }))

      await expect(mark(true)).rejects.toThrow("button--primary can’t be flaky")
      expect(summarizeRun((await records.loadRun(run.id))!)).toMatchObject({ passed: false, flaky: 0 })
      expect((await readEntries()) ?? {}).toEqual({})
    }
  })

  it("covers only the modes that have an approved picture, so a new mode that fails still blocks", async () => {
    const dark = "button--primary/dark"
    const failure = { status: "failed", reason: "play", message: "No button", image: null, content: null } as const

    const { mark, readEntries } = await startProject(
      createResult({ outcome: withoutViolations }),
      createResult({ key: dark, mode: "dark", baseline: null, outcome: failure })
    )

    expect(summarizeRun(await mark(true))).toMatchObject({ passed: false, flaky: 1, changed: 0, failed: 1 })
    expect(await readEntries()).toEqual({ [key]: { image: "old", violations: {}, flaky: true } })
  })

  it("covers a story whose picture was approved since the run, or before a browser upgrade", async () => {
    const failed: StoryOutcome = { status: "failed", reason: "play", message: "No button", image: null, content: null }
    const upgraded = await startProject(createResult({ baseline: null, outcome: failed }))
    const { environment } = upgraded.run
    const earlier = { ...environment, id: `${environment.id}-earlier`, browserVersion: "100.0.0.0" }
    await upgraded.records.updateBaselines({ ...upgraded.run, environment: earlier }, [
      { key, from: null, to: { image: "old", violations: {} } }
    ])
    const approved = await startProject(createResult({ baseline: null, outcome: captured(added) }))
    await saveDecisions(approved.records, approved.run, [accept("image")], approved.run)

    expect(summarizeRun(await upgraded.mark(true))).toMatchObject({ passed: true, flaky: 1, failed: 0 })
    await approved.mark(true)

    expect(await upgraded.readEntries()).toEqual({ [key]: { image: null, violations: {}, flaky: true } })
    expect(await approved.readEntries()).toEqual({ [key]: { image: "new", violations: {}, flaky: true } })
  })

  it("remembers here that a story isn't flaky any more, when the mark is from before a browser upgrade", async () => {
    const acceptedViolations = { "color-contrast": 2 }

    const { records, run, mark, readEntries } = await startProject(
      createResult({
        baseline: null,
        acceptedViolations,
        isFlaky: true,
        outcome: captured(added, acceptedViolations)
      })
    )

    await mark(false)
    expect(await readEntries()).toEqual({ [key]: { image: null, violations: acceptedViolations } })

    await saveDecisions(records, run, [accept("image")], run)
    expect(await readEntries()).toEqual({ [key]: { image: "new", violations: acceptedViolations } })
  })

  it("deletes the mark together with a removed story", async () => {
    const baseline = { image: "old", violations: {}, flaky: true } as const

    const { records, run, readEntries } = await startProject(
      createResult({ baseline, isFlaky: true, outcome: { status: "removed" } })
    )

    await saveDecisions(records, run, [accept("image")], run)

    expect(await readEntries()).toBeUndefined()
  })

  it("saves nothing while another branch is checked out", async () => {
    const { records, run, readEntries } = await startProject(createResult({ outcome: withoutViolations }))
    const elsewhere = { branch: "cards", commit: "def" }

    await expect(
      saveFlakyMark(records, run, { storyIds: ["button--primary"], isFlaky: true }, elsewhere)
    ).rejects.toThrow(/Switch to main/)
    expect(JSON.stringify(await readEntries())).not.toContain("flaky")
  })
})

describe("reviewing a run where a story already fails on main", () => {
  const review = { reviewer: null, submittedAt: "2026-01-02T00:00:00.000Z", note: "" }
  const failed = { status: "failed", reason: "play", message: "No button.", image: null, content: null } as const

  it.each([
    [true, { image: "new", violations: {} }],
    [false, undefined]
  ])("saves approvals when the failure is known: %s", async (isKnown, saved) => {
    const folder = await createTemporaryFolder()
    const records = localFiles({ baselines: path.join(folder, "baselines"), runs: path.join(folder, "runs") })
    const accessibility: AccessibilityResult = { status: "off" }

    const run = createRun([
      createResult({ baseline: null, outcome: { status: "captured", visual: added, accessibility, content: null } }),
      createResult({ key: "broken/default", storyId: "broken", outcome: { ...failed, isKnown } })
    ])

    await records.saveRun(run)

    const reviewed = await joinRun(await saveReview(records, run, [accept("image")], review, run))

    expect((await records.loadBaselines(run))?.entries[key]).toEqual(saved)
    expect(summarizeRun(reviewed).passed).toBe(isKnown)
  })
})

describe("matching a run with what is checked out", () => {
  const runFrom = (branch: string, commit: string): RunRecord => ({ ...createRun([]), branch, commit })

  it.each([
    ["the run's branch, whatever its commit", runFrom("cards", "abc"), { branch: "cards", commit: "def" }],
    ["the same commit, for a run without a branch", runFrom("unknown", "abc"), { branch: "unknown", commit: "abc" }],
    ["a new branch at that commit", runFrom("unknown", "abc"), { branch: "cards", commit: "abc" }],
    ["a folder without git", runFrom("unknown", "unknown"), { branch: "unknown", commit: "unknown" }]
  ])("allows %s", (_name, run, checkout) => {
    expect(() => checkBranch(run, checkout)).not.toThrow()
  })

  it.each([
    [
      "another branch",
      runFrom("cards", "abc"),
      { branch: "main", commit: "abc" },
      "This run is from the branch cards, but main is checked out. Switch to cards, then try again."
    ],
    [
      "no branch",
      runFrom("cards", "abc"),
      { branch: "unknown", commit: "abc" },
      "This run is from the branch cards, but no branch is checked out. Switch to cards, then try again."
    ],
    [
      "another commit, for a run without a branch",
      runFrom("unknown", "0123456789abcdef"),
      { branch: "main", commit: "def" },
      "This run has no branch. Switch to its commit, 01234567, or run Refracto again on the branch you want to change."
    ],
    [
      "a branch, for a run from a folder without git",
      runFrom("unknown", "unknown"),
      { branch: "main", commit: "abc" },
      "This run has no branch. Run Refracto again on the branch you want to change."
    ]
  ])("refuses %s, and says what to do", (_name, run, checkout, message) => {
    expect(() => checkBranch(run, checkout)).toThrow(message)
  })
})

describe("the merge gate", () => {
  it.each([
    ["an unchanged story", captured(unchanged, { "color-contrast": 2 }), true],
    ["fewer failing elements than accepted", captured(unchanged, { "color-contrast": 5 }), true],
    ["more failing elements than accepted", captured(unchanged, { "color-contrast": 1 }), false],
    ["a rule that never failed before", captured(unchanged), false],
    ["an accepted violation in a strict story", captured(unchanged, { "color-contrast": 2 }, true), false],
    ["a changed image", captured(changed, { "color-contrast": 2 }), false],
    ["a new story", captured(added, { "color-contrast": 2 }), false],
    ["a removed story", { status: "removed" }, false],
    ["a story that failed", { status: "failed", reason: "render", message: "", image: null, content: null }, false],
    [
      "a story that already fails on main",
      { status: "failed", reason: "render", message: "", image: null, content: null, isKnown: true },
      true
    ]
  ] satisfies [string, StoryOutcome, boolean][])("handles %s", (_name, outcome, passed) => {
    expect(summarizeRun(createRun([createResult({ outcome })])).passed).toBe(passed)
  })
})
