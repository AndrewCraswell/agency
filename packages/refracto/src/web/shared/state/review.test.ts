import { mapValues } from "es-toolkit"
import { describe, expect, it } from "vite-plus/test"
import { leadShot } from "../../../review/leadShot.ts"
import type { Change, Shot, Verdict } from "../../../review/model.ts"
import { findBlock, groupOf, isSetAside, isWaiting, verdictOf } from "../../../review/storyGroups.ts"
import { isOpenIssue, listScreenshots, NO_DECISIONS, type Decisions } from "../../../review/verdicts.ts"
import { sampleChange, sampleRun } from "../../testing/samples.ts"
import { EMPTY_DRAFT } from "./drafts.ts"
import { canReject, countWithDraft, findNext, firstShot } from "./review.ts"

const failed = sampleChange("dialog--default")
const withIssues = sampleChange("button--form")
const plain = sampleChange("button--primary")
const inFourModes = sampleChange("card--elevated")
const flaky = { evidence: null }

function first(change: Change) {
  return { change, shot: change.shots[0]! }
}

function withShots(change: Change, edit: Partial<Shot>): Change {
  return { ...change, shots: change.shots.map((shot) => ({ ...shot, ...edit })) }
}

function ignore(ids: readonly string[]): Decisions {
  return {
    ...NO_DECISIONS,
    acceptedIssues: { [withIssues.id]: Object.fromEntries(ids.map((id) => [id, "Fix is planned"])) }
  }
}

/** Decides about the first few modes of a story. */
function decide(change: Change, ...verdicts: readonly Verdict[]): Decisions {
  return {
    ...NO_DECISIONS,
    verdicts: { [change.id]: Object.fromEntries(verdicts.map((verdict, index) => [change.shots[index]!.id, verdict])) }
  }
}

describe("a story in several modes", () => {
  it("waits until every screenshot that changed has a decision", () => {
    expect(verdictOf(inFourModes, NO_DECISIONS)).toBeNull()
    expect(verdictOf(inFourModes, decide(inFourModes, "approved", "approved", "approved"))).toBeNull()
    expect(isWaiting(inFourModes, decide(inFourModes, "approved", "approved", "approved"))).toBe(true)
    expect(verdictOf(inFourModes, decide(inFourModes, "approved", "approved", "approved", "approved"))).toBe("approved")
  })

  it("is rejected as soon as one screenshot is, once the others have a decision", () => {
    expect(verdictOf(inFourModes, decide(inFourModes, "approved", "rejected"))).toBeNull()
    expect(verdictOf(inFourModes, decide(inFourModes, "approved", "rejected", "approved", "approved"))).toBe("rejected")
  })

  it("doesn’t wait for a mode without a change", () => {
    const [light, dark] = plain.shots
    const inDark = { ...plain, shots: [{ ...light!, isChanged: false, toDecide: null }, dark!] }
    const decided = { ...NO_DECISIONS, verdicts: { [plain.id]: { [dark!.id]: "approved" as const } } }

    expect(canReject(first(inDark))).toBe(false)
    expect(leadShot(inDark)?.id).toBe(dark!.id)
    expect(verdictOf(inDark, decided)).toBe("approved")
  })

  it("opens in the first mode that waits", () => {
    const [light, dark] = inFourModes.shots

    expect(firstShot(inFourModes, NO_DECISIONS)?.id).toBe(light!.id)
    expect(firstShot(inFourModes, decide(inFourModes, "approved"))?.id).toBe(dark!.id)
    expect(firstShot(inFourModes, decide(inFourModes, "approved", "approved", "approved", "approved"))?.id).toBe(
      light!.id
    )
  })
})

describe("what comes after a decision", () => {
  const ordered = [plain, inFourModes, withIssues]
  const idsOf = (next: ReturnType<typeof findNext>) => next && [next.change.id, next.shot.id]
  const [light, dark, ...others] = inFourModes.shots.map(({ id }) => id)

  it("is another mode of the same story, first those after it", () => {
    const [, second, third] = listScreenshots([inFourModes])

    expect(idsOf(findNext(ordered, second!, listScreenshots(ordered)))).toEqual([inFourModes.id, others[0]])
    expect(idsOf(findNext(ordered, third!, listScreenshots([inFourModes]).slice(0, 2)))).toEqual([
      inFourModes.id,
      light
    ])
    expect(idsOf(findNext(ordered, first(inFourModes), listScreenshots([inFourModes])))).toEqual([inFourModes.id, dark])
  })

  it("is the next story, and in the end one that was left out", () => {
    const waiting = listScreenshots([plain, withIssues])

    expect(findNext(ordered, first(inFourModes), waiting)?.change.id).toBe(withIssues.id)
    expect(findNext(ordered, first(withIssues), listScreenshots([plain]))?.change.id).toBe(plain.id)
    expect(findNext(ordered, first(plain), [])).toBeNull()
  })
})

describe("what holds back an approval", () => {
  it("is a failed test, or a new issue that nobody ignored", () => {
    expect(findBlock(first(plain), NO_DECISIONS)).toBeNull()
    expect(findBlock(first(failed), NO_DECISIONS)).toMatchObject({ tab: "tests" })
    expect(findBlock(first(withIssues), NO_DECISIONS)).toMatchObject({ tab: "accessibility" })
  })

  it("is only an issue that is new in the same mode", () => {
    const [light, dark] = withIssues.shots

    const inDark = {
      ...withIssues,
      issues: withIssues.issues.map((issue) => ({
        ...issue,
        states: { [light!.id]: "known" as const, [dark!.id]: "new" as const }
      }))
    }

    expect(findBlock({ change: inDark, shot: light! }, NO_DECISIONS)).toBeNull()
    expect(findBlock({ change: inDark, shot: dark! }, NO_DECISIONS)).toMatchObject({ tab: "accessibility" })
  })

  it("ends only after the last new issue is ignored", () => {
    const [one, two] = withIssues.issues.filter(isOpenIssue).map(({ id }) => id)

    expect(findBlock(first(withIssues), ignore([one!]))).not.toBeNull()
    expect(findBlock(first(withIssues), ignore([one!, two!]))).toBeNull()
  })

  it("isn’t a new issue that someone already accepted in the terminal", () => {
    const accepted = {
      ...withIssues,
      issues: withIssues.issues.map((issue) => ({
        ...issue,
        states: mapValues({ ...issue.states }, () => "ignored" as const)
      }))
    }

    expect(findBlock(first(accepted), NO_DECISIONS)).toBeNull()
    expect(groupOf(accepted, NO_DECISIONS)).toBe("change")
  })

  it("is what went wrong, when a story didn’t render", () => {
    const failure = { label: "Didn’t render", title: "The story didn’t render", details: "Boom" }
    const crashed = { ...withShots(plain, { hasFailed: true }), failure }

    expect(findBlock(first(crashed), NO_DECISIONS)).toMatchObject({ label: "Blocked by a failed story", tab: "tests" })
    expect(groupOf(crashed, NO_DECISIONS)).toBe("attention")
  })
})

describe("a mode where only issues are new", () => {
  const onlyIssues = withShots(withIssues, { isChanged: false, toDecide: "issues" })
  const newIssues = withIssues.issues.filter(isOpenIssue).map(({ id }) => id)

  it("is decided once all of them are ignored", () => {
    expect(isWaiting(onlyIssues, ignore(newIssues.slice(1)))).toBe(true)
    expect(isWaiting(onlyIssues, ignore(newIssues))).toBe(false)
    expect(verdictOf(onlyIssues, ignore(newIssues))).toBe("approved")
  })
})

describe("a flaky story", () => {
  // Nobody waits for its pictures, so the server doesn't ask for a decision either.
  const wobbly = { ...plain, flaky }

  it("asks about a mode that is gone, and opens on that mode", () => {
    const [shot] = plain.shots
    const shots = [shot!, { ...shot!, id: "phone", after: null, isRemoved: true }]
    const removed = { ...wobbly, shots }

    expect(isWaiting(removed, NO_DECISIONS)).toBe(true)
    expect(groupOf(removed, NO_DECISIONS)).toBe("change")
    expect(leadShot(removed)?.id).toBe("phone")
    expect(leadShot({ ...removed, flaky: null })?.id).toBe(shot!.id)
  })

  it("asks about a mode that never had an approved picture, also when it fails there", () => {
    const [shot] = plain.shots
    const added = { ...shot!, id: "phone", before: null, isNew: true }
    const appears = { ...wobbly, shots: [shot!, added] }
    const fails = { ...wobbly, shots: [shot!, { ...added, hasFailed: true }] }

    expect(isWaiting(appears, NO_DECISIONS)).toBe(true)
    expect(leadShot(appears)?.id).toBe("phone")
    expect(groupOf(fails, NO_DECISIONS)).toBe("attention")
    expect(canReject({ change: fails, shot: fails.shots[1]! })).toBe(true)
  })

  it("is set aside once its last new issue is ignored", () => {
    const newIssues = withIssues.issues.filter(isOpenIssue).map(({ id }) => id)

    expect(isSetAside({ ...withIssues, flaky }, NO_DECISIONS)).toBe(false)
    expect(groupOf({ ...withIssues, flaky }, NO_DECISIONS)).toBe("attention")
    expect(isSetAside({ ...withIssues, flaky }, ignore(newIssues))).toBe(true)
  })

  it("can still be decided on, but a failure in it can’t", () => {
    const failing = { ...failed, issues: [], flaky }

    expect(groupOf(failing, NO_DECISIONS)).toBe("flaky")
    expect(findBlock(first(wobbly), NO_DECISIONS)).toBeNull()
    expect(canReject(first(wobbly))).toBe(true)
    expect(findBlock(first(failing), NO_DECISIONS)).toMatchObject({ tab: "tests" })
    expect(canReject(first(failing))).toBe(false)
    expect(canReject(first(failed))).toBe(true)
  })
})

describe("a changed story whose approved picture isn’t on this computer", () => {
  const [shot] = plain.shots

  const uncompared = {
    ...plain,
    shots: [
      { ...shot!, id: "other" },
      { ...shot!, id: "uncompared", isUncompared: true, before: null, isBeforeMissing: true, percent: null }
    ]
  }

  it("needs attention, and only that mode can’t be approved", () => {
    const [other, missing] = listScreenshots([uncompared])

    expect(groupOf(uncompared, NO_DECISIONS)).toBe("attention")
    expect(findBlock(other!, NO_DECISIONS)).toBeNull()
    expect(findBlock(missing!, NO_DECISIONS)).toMatchObject({ tab: "visual" })
    expect(findBlock({ ...missing!, change: { ...uncompared, flaky } }, NO_DECISIONS)).not.toBeNull()
  })

  it("opens on the picture that has nothing to compare with", () => {
    expect(leadShot(uncompared)?.id).toBe("uncompared")
  })
})

describe("a story that already fails on main", () => {
  const known = { ...withShots(failed, { toDecide: null }), issues: [], failsOnMain: true, needsDecision: false }

  it("has a group of its own, and waits for nobody", () => {
    expect(groupOf(known, NO_DECISIONS)).toBe("known")
    expect(isWaiting(known, NO_DECISIONS)).toBe(false)
  })

  it("keeps no decision that someone made before the failure was recorded", () => {
    expect(groupOf(known, decide(known, "rejected"))).toBe("known")
  })

  it("doesn’t hold back a change in another mode, which is the one to show first", () => {
    const [shot] = failed.shots

    const shots = [
      { ...shot!, toDecide: null },
      { ...shot!, id: "phone", hasFailed: false }
    ]

    const changedToo = { ...failed, shots, issues: [], failsOnMain: true, needsDecision: true }

    expect(groupOf(changedToo, NO_DECISIONS)).toBe("change")
    expect(leadShot(changedToo)?.id).toBe("phone")
    expect(findBlock({ change: changedToo, shot: shots[1]! }, NO_DECISIONS)).toBeNull()
  })
})

describe("counting unsent decisions", () => {
  it("uses the counts that go with them", () => {
    const run = sampleRun("1042")
    const counts = { ...run.counts, open: run.counts.open - 1, approved: run.counts.approved + 1 }

    expect(countWithDraft(run, EMPTY_DRAFT)).toEqual(run.counts)
    expect(countWithDraft(run, { ...EMPTY_DRAFT, counts })).toEqual(counts)
  })

  it("leaves a finished run alone", () => {
    const finished = sampleRun("1038")
    const counts = { ...finished.counts, open: 1 }

    expect(countWithDraft(finished, { ...EMPTY_DRAFT, counts })).toEqual(finished.counts)
  })
})
