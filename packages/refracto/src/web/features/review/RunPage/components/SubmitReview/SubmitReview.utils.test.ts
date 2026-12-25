import { describe, expect, it } from "vite-plus/test"
import type { Reviewer, RunSummary } from "../../../../../../review/model.ts"
import { sampleRun } from "../../../../../testing/samples.ts"
import { describeNextStep, describeResult, findStanding } from "./SubmitReview.utils.ts"

const run = sampleRun("1042")
const [someone] = run.reviewers

const reviewer = (name: string, state: Reviewer["state"], isOptional = false): Reviewer => ({
  ...someone!,
  person: { ...someone!.person, id: name, name: `${name} Smith` },
  state,
  isOptional
})

const withReviewers = (...reviewers: Reviewer[]): RunSummary => ({ ...run, neededApprovals: 2, reviewers })

const next = (reviewed: RunSummary, isRejecting = false) =>
  describeNextStep(reviewed, isRejecting, findStanding(reviewed, "Me"))

const result = (reviewed: RunSummary) => describeResult(reviewed, false, findStanding(reviewed, "Me"))
const me = reviewer("Me", "waiting")

describe("what comes after a review", () => {
  it("goes without saying when nobody else is needed", () => {
    const reviewed = withReviewers(me, reviewer("Kat", "approved"))

    expect(next(reviewed)).toBeNull()
    expect(result(reviewed)).toEqual({ title: "Run approved", body: "The pull request can merge now." })
  })

  it("waits for required people only", () => {
    const reviewed = withReviewers(me, reviewer("Kat", "waiting"), reviewer("Mona", "waiting", true))

    expect(next(reviewed)).toBe("Can merge once Kat approves too.")
    expect(result(reviewed).body).toBe("Still waiting for Kat Smith.")
  })

  it("names who asked for changes first", () => {
    const reviewed = withReviewers(me, reviewer("Kat", "rejected"), reviewer("Mona", "waiting"))

    expect(next(reviewed)).toBe("Kat asked for changes, so the pull request waits until Kat approves too.")
  })

  it("counts the approvals it needs", () => {
    expect(next(withReviewers(me))).toBe("The pull request needs one more approval after yours.")
    expect(result(withReviewers(me)).body).toBe("It still needs one more approval.")
  })

  it("doesn’t block when an optional reviewer asks for changes", () => {
    expect(next(withReviewers(reviewer("Me", "waiting", true)), true)).toBe(
      "You’re an optional reviewer, so the pull request can still merge."
    )
  })

  it("says nothing about a pull request that isn’t there", () => {
    expect(next({ ...withReviewers(me), pullRequest: null }, true)).toBeNull()
  })
})
