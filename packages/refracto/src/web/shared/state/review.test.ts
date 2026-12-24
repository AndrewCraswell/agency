import { describe, expect, it } from "vitest"
import { sampleChange, sampleRun } from "../../testing/samples.ts"
import { EMPTY_DRAFT, type Draft } from "./drafts.ts"
import {
  canReject,
  countWithDraft,
  describeFlag,
  findBlock,
  groupOf,
  isSetAside,
  isWaiting,
  leadShot
} from "./review.ts"

const failed = sampleChange("dialog--default")
const withIssues = sampleChange("button--form")
const plain = sampleChange("button--primary")

function accept(ids: readonly string[]): Draft {
  return {
    ...EMPTY_DRAFT,
    acceptedIssues: { [withIssues.id]: Object.fromEntries(ids.map((id) => [id, "Fix is planned"])) }
  }
}

describe("what holds back an approval", () => {
  it("is a failed test, or a new issue that nobody accepted", () => {
    expect(findBlock(plain, EMPTY_DRAFT)).toBeNull()
    expect(findBlock(failed, EMPTY_DRAFT)).toMatchObject({ tab: "tests" })
    expect(findBlock(withIssues, EMPTY_DRAFT)).toMatchObject({ tab: "accessibility" })
  })

  it("ends only after the last new issue is accepted", () => {
    const [first, second] = withIssues.issues.filter(({ isNew }) => isNew).map(({ id }) => id)

    expect(findBlock(withIssues, accept([first!]))).not.toBeNull()
    expect(findBlock(withIssues, accept([first!, second!]))).toBeNull()
  })

  it("isn’t a new issue that someone already accepted in the terminal", () => {
    const accepted = { ...withIssues, issues: withIssues.issues.map((issue) => ({ ...issue, isAccepted: true })) }

    expect(findBlock(accepted, EMPTY_DRAFT)).toBeNull()
    expect(groupOf(accepted, EMPTY_DRAFT)).toBe("change")
    expect(describeFlag(accepted)).toBeNull()
  })

  it("isn’t a failed test in a flaky story, but a new issue still counts", () => {
    const flaky = { evidence: null }

    expect(groupOf({ ...failed, issues: [], flaky }, EMPTY_DRAFT)).toBe("flaky")
    expect(groupOf({ ...withIssues, flaky }, EMPTY_DRAFT)).toBe("attention")
  })
})

it("asks about a flaky story that is gone in one mode, and opens on that mode", () => {
  const [shot] = plain.shots
  const shots = [shot!, { ...shot!, id: "phone", after: null, isRemoved: true }]
  const flaky = { ...plain, shots, flaky: { evidence: null } }

  expect(isWaiting(flaky, EMPTY_DRAFT)).toBe(true)
  expect(groupOf(flaky, EMPTY_DRAFT)).toBe("change")
  expect(leadShot(flaky)?.id).toBe("phone")
  expect(leadShot({ ...flaky, flaky: null })?.id).toBe(shot!.id)
})

it("sets a flaky story aside once its last new issue is accepted", () => {
  const flaky = { ...withIssues, flaky: { evidence: null } }
  const newIssues = withIssues.issues.filter(({ isNew }) => isNew).map(({ id }) => id)

  expect(isSetAside(flaky, EMPTY_DRAFT)).toBe(false)
  expect(isSetAside(flaky, accept(newIssues))).toBe(true)
})

it("lets people decide on a flaky story, but not on a failure in it", () => {
  const flaky = { evidence: null }

  expect(findBlock({ ...plain, flaky }, EMPTY_DRAFT)).toBeNull()
  expect(canReject({ ...plain, flaky }, EMPTY_DRAFT)).toBe(true)
  expect(findBlock({ ...failed, issues: [], flaky }, EMPTY_DRAFT)).toMatchObject({ tab: "tests" })
  expect(canReject({ ...failed, issues: [], flaky }, EMPTY_DRAFT)).toBe(false)
  expect(canReject(failed, EMPTY_DRAFT)).toBe(true)
})

describe("a changed story whose approved picture isn’t on this computer", () => {
  const [shot] = plain.shots
  const uncompared = {
    ...plain,
    isUncompared: true,
    shots: [
      { ...shot!, id: "other" },
      { ...shot!, id: "uncompared", before: null, isBeforeMissing: true, percent: null }
    ]
  }

  it("needs attention and can’t be approved, even when it is flaky", () => {
    expect(groupOf(uncompared, EMPTY_DRAFT)).toBe("attention")
    expect(findBlock(uncompared, EMPTY_DRAFT)).toMatchObject({ tab: "visual" })
    expect(findBlock({ ...uncompared, flaky: { evidence: null } }, EMPTY_DRAFT)).not.toBeNull()
  })

  it("isn’t called new, and opens on the picture that has nothing to compare with", () => {
    expect(describeFlag(uncompared)).toEqual({ status: "warning", label: "Can’t compare" })
    expect(leadShot(uncompared)?.id).toBe("uncompared")
  })
})

it("doesn’t count a story that didn’t render as a failed test", () => {
  const crashed = {
    ...plain,
    failure: { label: "Didn’t render", title: "The story didn’t render", details: "Boom" }
  }

  expect(describeFlag(crashed)).toEqual({ status: "failed", label: "Didn’t render" })
  expect(findBlock(crashed, EMPTY_DRAFT)).toMatchObject({ label: "Blocked by a failed story", tab: "tests" })
  expect(groupOf(crashed, EMPTY_DRAFT)).toBe("attention")
})

describe("a story that already fails on main", () => {
  const known = { ...failed, failsOnMain: true, needsDecision: false }

  it("has a group of its own, and waits for nobody", () => {
    expect(groupOf(known, EMPTY_DRAFT)).toBe("known")
    expect(isWaiting(known, EMPTY_DRAFT)).toBe(false)
    expect(describeFlag(known)).toEqual(describeFlag(failed))
  })

  it("keeps no decision that someone made before the failure was recorded", () => {
    const rejected: Draft = {
      ...EMPTY_DRAFT,
      verdicts: { [known.id]: { verdict: "rejected", saved: null, size: 1 } }
    }

    expect(groupOf(known, rejected)).toBe("known")
  })

  it("doesn’t hold back a change in another mode, which is the one to show first", () => {
    const [shot] = failed.shots
    const shots = [shot!, { ...shot!, id: "phone", hasFailed: false }]
    const changedToo = { ...failed, shots, failsOnMain: true, needsDecision: true }

    expect(groupOf(changedToo, EMPTY_DRAFT)).toBe("change")
    expect(findBlock(changedToo, EMPTY_DRAFT)).toBeNull()
    expect(describeFlag(changedToo)).toBeNull()
    expect(leadShot(changedToo)?.id).toBe("phone")
  })
})

describe("counting unsent decisions", () => {
  const run = sampleRun("1042")
  const { counts } = run
  const draftOf = (verdict: Draft["verdicts"][string]): Draft => ({ ...EMPTY_DRAFT, verdicts: { story: verdict } })

  it("moves a decided story from open to decided", () => {
    const next = countWithDraft(run, draftOf({ verdict: "approved", saved: null, size: 1 }))

    expect(next).toMatchObject({
      open: counts.open - 1,
      decided: counts.decided + 1,
      approved: counts.approved + 1
    })
  })

  it("puts a saved decision back in the open ones when someone undoes it", () => {
    const next = countWithDraft(run, draftOf({ verdict: null, saved: "approved", size: 1 }))

    expect(next).toMatchObject({
      open: counts.open + 1,
      decided: counts.decided - 1,
      approved: counts.approved - 1
    })
  })

  it("counts a flaky story, which waits for nobody, only while it has a decision", () => {
    const decided = countWithDraft(run, draftOf({ verdict: "approved", saved: null, size: 1, isOptional: true }))
    const undone = countWithDraft(run, draftOf({ verdict: null, saved: "approved", size: 1, isOptional: true }))

    expect(decided).toMatchObject({ open: counts.open, decided: counts.decided + 1, changed: counts.changed + 1 })
    expect(undone).toMatchObject({ open: counts.open, decided: counts.decided - 1, changed: counts.changed - 1 })
  })

  it("leaves a finished run alone", () => {
    const finished = sampleRun("1038")

    expect(countWithDraft(finished, draftOf({ verdict: "approved", saved: null, size: 1 }))).toEqual(finished.counts)
  })
})
