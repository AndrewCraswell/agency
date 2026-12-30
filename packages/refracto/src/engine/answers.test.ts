import { describe, expect, it } from "vite-plus/test"
import type { Decision, RunRecord } from "../contracts/runRecord.ts"
import { BROKEN, changedCards } from "../fixtures/changedCards.ts"
import { headOf, sliceRun } from "../slicedRun.ts"
import {
  canTakeBack,
  saveAnswer,
  saveSettled,
  saveSharedFlakyMark,
  settle,
  takeAnswerBack,
  type Asked
} from "./answers.ts"
import { saveReview, type ReviewDecision } from "./decisions.ts"

const OLD = { card: "old", icon: "old" }
const NEW = { card: "new", icon: "new" }

const required = (personId: string): Asked => ({ personId, isOptional: false })
const optional = (personId: string): Asked => ({ personId, isOptional: true })

const toDecisions = (choices: Readonly<Record<string, Decision>>): ReviewDecision[] =>
  Object.entries(choices).map(([story, decision]) => ({ key: `${story}/default`, part: "image", decision }))

const ALL = { card: "accepted", icon: "accepted" } as const

/** Two pictures changed, and these people were asked. */
async function prepare(...asked: readonly Asked[]) {
  const { records, run, readImages } = await changedCards()
  const load = async (): Promise<RunRecord> => (await records.loadRun(run.id))!

  return {
    load,
    readImages,
    answer: (personId: string, choices: Readonly<Record<string, Decision>>) =>
      saveAnswer(
        records,
        run,
        toDecisions(choices),
        {
          reviewer: { name: personId, email: `${personId}@example.com` },
          submittedAt: new Date().toISOString(),
          note: ""
        },
        run,
        { personId, asked }
      ),
    takeBack: (personId: string) => takeAnswerBack(records, run, run, { personId, asked }),
    settle: async (next: readonly Asked[]) => saveSettled(records, run, run, next),
    markFlaky: (storyId: string) =>
      saveSharedFlakyMark(records, run, { storyIds: [storyId], isFlaky: true }, run, asked),
    readVerdicts: async () =>
      Object.fromEntries(((await load()).answers ?? []).map(({ personId, verdict }) => [personId, verdict]))
  }
}

describe("a run with several reviewers", () => {
  it("takes one approval when nobody has to answer", async () => {
    const { answer, load, readImages } = await prepare(optional("ben"))
    await answer("ada", ALL)

    expect(await readImages()).toEqual(NEW)
    expect((await load()).review).toMatchObject({ reviewer: { name: "ada" } })
  })

  it("waits for everyone who has to answer before the pictures count", async () => {
    const { answer, load, readImages, readVerdicts } = await prepare(required("ada"), required("ben"))
    await answer("ada", ALL)

    expect(await readImages()).toEqual(OLD)
    expect((await load()).review).toBeNull()

    await answer("ben", ALL)

    expect(await readImages()).toEqual(NEW)
    expect((await load()).review).toMatchObject({ reviewer: { name: "ben" } })
    expect(await readVerdicts()).toEqual({ ada: "approved", ben: "approved" })
  })

  it("counts both approvals when they come at the same moment", async () => {
    const { answer, readImages, readVerdicts } = await prepare(required("ada"), required("ben"))
    await Promise.all([answer("ada", ALL), answer("ben", ALL)])

    expect(await readVerdicts()).toEqual({ ada: "approved", ben: "approved" })
    expect(await readImages()).toEqual(NEW)
  })

  it("only counts someone's approval once they approved every picture themself", async () => {
    const { answer, readImages, readVerdicts } = await prepare(required("ada"), required("ben"))
    await answer("ada", ALL)
    await answer("ben", { card: "accepted" })
    expect(await readVerdicts()).toEqual({ ada: "approved", ben: null })
    expect(await readImages()).toEqual(OLD)

    await answer("ben", { icon: "accepted" })
    expect(await readVerdicts()).toEqual({ ada: "approved", ben: "approved" })
    expect(await readImages()).toEqual(NEW)
  })

  it("stays rejected until the person who asked for changes approves it", async () => {
    const { answer, load, readImages, takeBack } = await prepare(required("ada"), required("ben"))
    await answer("ada", { card: "rejected", icon: "accepted" })
    expect((await load()).review).toBeNull()

    await answer("ben", ALL)
    expect((await load()).review).not.toBeNull()
    expect(await readImages()).toEqual(OLD)

    await takeBack("ben")
    await takeBack("ada")
    await answer("ada", ALL)
    expect(await readImages()).toEqual(OLD)
    await answer("ben", ALL)
    expect(await readImages()).toEqual(NEW)
  })

  it("lets someone take a rejection back after someone else has answered", async () => {
    const { answer, load, readImages, readVerdicts, takeBack } = await prepare(required("ada"), required("ben"))
    await answer("ada", { card: "rejected", icon: "accepted" })
    await answer("ben", ALL)
    expect(canTakeBack(await load(), "ada")).toBe(true)

    await takeBack("ada")
    expect(await readVerdicts()).toEqual({ ben: "approved" })
    expect((await load()).review).toBeNull()
    expect(await readImages()).toEqual(OLD)
    expect(canTakeBack(await load(), "ben")).toBe(true)

    await answer("ada", ALL)
    expect(await readImages()).toEqual(NEW)
  })

  it("keeps what is in the baselines when someone takes a rejection back later", async () => {
    const { answer, load, readImages, takeBack } = await prepare()
    await answer("ada", { icon: "accepted" })
    await answer("ada", { card: "rejected" })
    await answer("ben", { card: "rejected" })

    await takeBack("ada")
    expect(await readImages()).toEqual({ card: "old", icon: "new" })

    await takeBack("ben")
    expect(await readImages()).toEqual({ card: "old", icon: "new" })
    expect((await load()).review).toBeNull()
  })

  it("ends the wait when the only rejection is taken back, and nobody can undo that", async () => {
    const { answer, load, readImages, takeBack } = await prepare()
    await answer("ada", { card: "rejected", icon: "accepted" })
    await answer("ben", ALL)
    expect(await readImages()).toEqual(OLD)

    await takeBack("ada")
    expect(await readImages()).toEqual(NEW)
    expect((await load()).review).toMatchObject({ reviewer: { name: "ben" } })
    expect(canTakeBack(await load(), "ben")).toBe(false)
  })

  it("remembers what someone approved beside a picture that they rejected", async () => {
    const { answer, readImages, readVerdicts } = await prepare(required("ada"), required("ben"))
    await answer("ada", { card: "rejected", icon: "accepted" })
    await answer("ben", ALL)
    await answer("ada", { card: "accepted" })

    expect(await readVerdicts()).toEqual({ ada: "approved", ben: "approved" })
    expect(await readImages()).toEqual(NEW)
  })

  it("remembers it for someone who approved everything before, too", async () => {
    const { answer, readImages, readVerdicts } = await prepare(required("ada"), required("ben"))
    await answer("ada", ALL)
    await answer("ada", { card: "rejected" })
    await answer("ben", ALL)

    expect(await readVerdicts()).toMatchObject({ ada: "rejected" })
    expect(await readImages()).toEqual(OLD)

    await answer("ada", { card: "accepted" })

    expect(await readImages()).toEqual(NEW)
  })

  it("keeps two people's rejections apart", async () => {
    const { answer, readImages, readVerdicts } = await prepare(required("ada"), required("ben"))
    await answer("ada", { card: "rejected", icon: "accepted" })
    await answer("ben", { card: "accepted", icon: "rejected" })
    await answer("ada", { card: "accepted" })
    expect(await readVerdicts()).toEqual({ ada: "approved", ben: "rejected" })
    expect(await readImages()).toEqual(OLD)

    await answer("ben", { icon: "accepted" })
    expect(await readVerdicts()).toEqual({ ada: "approved", ben: "approved" })
    expect(await readImages()).toEqual(NEW)
  })

  it("no longer needs an answer about a rejected picture that someone marks as flaky", async () => {
    const { answer, markFlaky, readVerdicts, load } = await prepare(required("ada"), required("ben"))
    await answer("ada", { card: "rejected", icon: "accepted" })
    await markFlaky("card")
    await answer("ben", { icon: "accepted" })

    expect(await readVerdicts()).toEqual({ ada: "approved", ben: "approved" })
    expect((await load()).review).toMatchObject({ reviewer: { name: "ben" } })
  })

  it("lets an optional reviewer ask for changes without holding anything up", async () => {
    const { answer, load, readImages, readVerdicts, takeBack } = await prepare(required("ada"), optional("cleo"))
    await answer("cleo", { card: "rejected", icon: "accepted" })
    const { results } = await load()
    expect(results.map(({ decisions }) => decisions.image)).toEqual([null, null])

    await answer("ada", ALL)
    expect(await readImages()).toEqual(NEW)
    expect(await readVerdicts()).toEqual({ cleo: "rejected", ada: "approved" })

    await takeBack("cleo")
    expect(await readVerdicts()).toEqual({ ada: "approved" })
    expect(await readImages()).toEqual(NEW)
  })

  it("brings back what someone else approved before", async () => {
    const { answer, load, readImages, readVerdicts, takeBack } = await prepare(required("ada"), required("ben"))
    await answer("ada", ALL)
    await answer("ben", ALL)
    expect(canTakeBack(await load(), "ada")).toBe(false)
    expect(canTakeBack(await load(), "ben")).toBe(true)
    await expect(takeBack("ada")).rejects.toThrow("ben reviewed this run last")

    await takeBack("ben")
    expect(await readImages()).toEqual(OLD)
    expect((await load()).review).toBeNull()
    expect(await readVerdicts()).toEqual({ ada: "approved" })

    await answer("ben", ALL)
    expect(await readImages()).toEqual(NEW)
  })

  it("still waits for a required reviewer when the last rejected picture is marked as flaky", async () => {
    const { answer, load, markFlaky, readImages } = await prepare(required("ada"), required("ben"))
    await answer("ada", { card: "rejected" })
    await answer("ben", ALL)
    await markFlaky("card")

    expect(await readImages()).toEqual(OLD)
    expect((await load()).review).toBeNull()

    await answer("ada", { icon: "accepted" })
    expect(await readImages()).toEqual(NEW)
  })

  it("waits for its reviewers after a mark, also when someone reviewed it before they were asked", async () => {
    const { records, run, readImages } = await changedCards()
    const review = { reviewer: { name: "Mona", email: "" }, submittedAt: "2026-01-01T00:00:00Z", note: "" }
    await saveReview(records, run, toDecisions({ card: "rejected", icon: "accepted" }), review, run)
    const mark = { storyIds: ["card"], isFlaky: true }

    const waiting = await saveSharedFlakyMark(records, run, mark, run, [required("ada")])
    expect(headOf(waiting).review).toBeNull()
    expect(await readImages()).toEqual(OLD)
  })

  it("ends the wait when a picture that someone rejected is marked as flaky", async () => {
    const { answer, load, markFlaky, readImages } = await prepare(required("ada"), required("ben"))
    await answer("ada", { card: "rejected", icon: "accepted" })
    await answer("ben", { icon: "accepted", card: "accepted" })
    expect(await readImages()).toEqual(OLD)

    await markFlaky("card")
    expect(await readImages()).toEqual(NEW)
    expect((await load()).review).not.toBeNull()
    expect(canTakeBack(await load(), "ben")).toBe(false)
  })

  it("ends the wait when the last person approves and records how a story fails", async () => {
    const { records, run, readImages } = await changedCards(["card", "icon"], { hasFailure: true })
    const asked = [required("ada"), required("ben")]
    const recorded: ReviewDecision = { key: `${BROKEN}/default`, part: "failure", decision: "accepted" }
    const review = (name: string) => ({ reviewer: { name, email: "" }, submittedAt: "2026-01-01T00:00:00Z", note: "" })
    await saveAnswer(records, run, toDecisions(ALL), review("ada"), run, { personId: "ada", asked })
    expect(await readImages()).toMatchObject(OLD)

    const saved = await saveAnswer(records, run, [...toDecisions(ALL), recorded], review("ben"), run, {
      personId: "ben",
      asked
    })

    expect(headOf(saved).answers).toMatchObject([
      { personId: "ada", verdict: "approved" },
      { personId: "ben", verdict: "approved" }
    ])
    expect(headOf(saved).review).toMatchObject({ reviewer: { name: "ben" } })
    expect(await readImages()).toMatchObject(NEW)
    expect((await records.loadBaselines(run))?.entries[`${BROKEN}/default`]?.failure).toBeDefined()
  })

  it("keeps an older review when an optional reviewer rejects something twice", async () => {
    const { records, run, readImages } = await changedCards()
    const review = { reviewer: { name: "Mona", email: "" }, submittedAt: "2026-01-01T00:00:00Z", note: "" }
    const asked = [optional("ada")]
    await saveReview(records, run, toDecisions(ALL), review, run)
    await saveAnswer(records, run, toDecisions({ card: "rejected" }), review, run, { personId: "ada", asked })

    const saved = await saveAnswer(records, run, toDecisions({ icon: "rejected" }), review, run, {
      personId: "ada",
      asked
    })

    expect(headOf(saved).review).toEqual(review)
    expect(await readImages()).toEqual(NEW)
  })

  it("leaves nothing approved when both people take back what they said", async () => {
    const { answer, load, readImages, takeBack } = await prepare(optional("ada"))
    await answer("ada", ALL)
    await answer("cleo", { card: "rejected" })
    await answer("ada", { icon: "rejected" })
    await takeBack("ada")
    await takeBack("cleo")

    expect(await readImages()).toEqual(OLD)
    expect((await load()).review).toBeNull()
  })

  it("ends the wait when nobody has to answer anymore", async () => {
    const { answer, load, readImages, settle: end } = await prepare(required("ada"), required("ben"))
    await answer("ada", ALL)
    expect(await settle(sliceRun(await load()), [required("ada"), required("ben")])).toBe("waiting")

    await end([required("ada"), optional("ben")])
    expect(await readImages()).toEqual(NEW)
    expect((await load()).review).toMatchObject({ reviewer: { name: "ada" } })
  })

  it("ends the wait with a rejection, too", async () => {
    const { answer, load, readImages, settle: end } = await prepare(required("ada"), required("ben"))
    await answer("ada", { card: "rejected", icon: "accepted" })
    await end([required("ada")])

    expect((await load()).review).toMatchObject({ reviewer: { name: "ada" } })
    expect(await readImages()).toEqual(OLD)
  })
})
