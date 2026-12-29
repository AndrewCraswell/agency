import { describe, expect, it } from "vite-plus/test"
import type { Decision, RunRecord } from "../contracts/runRecord.ts"
import { changedCards } from "../fixtures/changedCards.ts"
import { canTakeBack, saveAnswer, saveSettled, settle, takeAnswerBack, type Asked } from "./answers.ts"
import { saveFlakyMark, type ReviewDecision } from "./decisions.ts"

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
    markFlaky: (storyId: string) => saveFlakyMark(records, run, { storyIds: [storyId], isFlaky: true }, run),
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

    await expect(takeBack("ada")).rejects.toThrow("ben reviewed this run last")
    await takeBack("ben")
    await takeBack("ada").catch(() => null)
    await answer("ada", ALL)
    expect(await readImages()).toEqual(OLD)
    await answer("ben", ALL)
    expect(await readImages()).toEqual(NEW)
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

    await takeBack("ben")
    expect(await readImages()).toEqual(OLD)
    expect((await load()).review).toBeNull()
    expect(await readVerdicts()).toEqual({ ada: "approved" })

    await answer("ben", ALL)
    expect(await readImages()).toEqual(NEW)
  })

  it("ends the wait when nobody has to answer anymore", async () => {
    const { answer, load, readImages, settle: end } = await prepare(required("ada"), required("ben"))
    await answer("ada", ALL)
    expect(settle(await load(), [required("ada"), required("ben")])).toBe("waiting")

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
