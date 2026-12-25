import { describe, expect, it } from "vite-plus/test"
import type { Reviewer } from "../../../../review/model.ts"
import { sampleRun } from "../../../testing/samples.ts"
import { countAnswers, describeReviewers, sortReviewers } from "./Reviewers.utils.ts"

const [someone] = sampleRun("1042").reviewers

const answer = (id: string, state: Reviewer["state"], isOptional = false): Reviewer => ({
  ...someone!,
  person: { ...someone!.person, id, name: id.toUpperCase() },
  state,
  answeredAt: state === "waiting" ? null : "2026-01-01T00:00:00Z",
  isOptional
})

const all = [answer("a", "approved"), answer("w", "waiting", true), answer("me", "waiting"), answer("r", "rejected")]

describe("the people who review a run", () => {
  it("start with what needs action", () => {
    expect(sortReviewers(all, "me").map(({ person }) => person.id)).toEqual(["r", "me", "w", "a"])
  })

  it("are described in one sentence", () => {
    expect(describeReviewers(all, "me", () => "Yesterday")).toBe(
      "Reviewers: R, asked for changes yesterday; You, your turn; W, optional, not reviewed yet; A, approved yesterday"
    )
  })

  it("count once they answer", () => {
    expect(countAnswers({ reviewers: all })).toBe(2)
  })
})
