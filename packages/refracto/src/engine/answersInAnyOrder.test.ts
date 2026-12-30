import { describe, expect, it } from "vite-plus/test"
import type { Decision, RunRecord } from "../contracts/runRecord.ts"
import { createChance, type Chance } from "../fixtures/chance.ts"
import { BROKEN, changedCards } from "../fixtures/changedCards.ts"
import { sliceRun } from "../slicedRun.ts"
import {
  canTakeBack,
  saveAnswer,
  saveSettled,
  saveSharedFlakyMark,
  settle,
  takeAnswerBack,
  type Asked
} from "./answers.ts"
import { passes } from "./gate.ts"

const PEOPLE = ["ada", "ben", "cleo"]
const PICTURES = ["card", "icon", "menu"]
const ORDERS = 1000
const PARTS = [0, 1, 2, 3]
const STEPS = 14

/** What someone says about each picture. For the story that fails, it is whether to record how it does. */
type Choices = Readonly<Record<string, Decision>>

interface Answered {
  personId: string
  choices: Choices | undefined
}

/** What everyone said last, kept in the simplest way that there is. */
interface Expected {
  said: Map<string, Choices>
  /** Whoever decided last, and what they had said before that. */
  last: Answered | null
  /** What was in the baselines before that. */
  savedBefore: ReadonlySet<string>
  flaky: Set<string>
  /** No longer flaky, but approved while they were. What is in the baselines counts for everyone. */
  settled: Set<string>
}

const says = (choices: Choices | undefined, decision: Decision) => Object.values(choices ?? {}).includes(decision)

/** Whether everyone who has to approve has last approved every picture. */
function isAgreed({ said, flaky, settled }: Expected, asked: readonly Asked[], pictures: readonly string[]): boolean {
  const approves = (id: string, picture: string) => said.get(id)?.[picture] === "accepted"
  const optional = asked.flatMap(({ personId, isOptional }) => (isOptional ? [personId] : []))
  const needed = asked.flatMap(({ personId, isOptional }) => (isOptional ? [] : [personId]))
  // What an optional reviewer rejects is only an opinion. From anyone else, it counts.
  const counting = PEOPLE.filter((id) => !optional.includes(id) || !says(said.get(id), "rejected"))

  return (
    needed.every((id) => said.has(id)) &&
    counting.some((id) => said.has(id)) &&
    !counting.some((id) => says(said.get(id), "rejected")) &&
    // While nobody has to answer, one approval of each picture is enough. A flaky one needs none.
    pictures.every(
      (picture) =>
        flaky.has(picture) ||
        settled.has(picture) ||
        (needed.length > 0 ? needed.every((id) => approves(id, picture)) : counting.some((id) => approves(id, picture)))
    )
  )
}

function chooseReviewers(chance: Chance): readonly Asked[] {
  const people = chance.happens(0.5) ? PEOPLE : PEOPLE.slice(0, 2)
  const asked = people.map((personId) => ({ personId, isOptional: chance.happens(0.2) }))

  return chance.happens(0.2) ? asked.slice(1) : asked
}

function chooseDecisions(chance: Chance, pictures: readonly string[], recordsFailure = false): Choices {
  const choices = choosePictures(chance, pictures)

  return recordsFailure ? { ...choices, [BROKEN]: "accepted" } : choices
}

const choosePictures = (chance: Chance, pictures: readonly string[]): Choices => {
  if (chance.happens(0.4)) {
    return Object.fromEntries(pictures.map((picture) => [picture, "accepted"]))
  }

  const chosen = pictures.filter(() => chance.happens(0.6))
  const some = chosen.length > 0 ? chosen : [chance.pick(pictures)]

  return Object.fromEntries(some.map((picture) => [picture, chance.happens(0.65) ? "accepted" : "rejected"]))
}

async function prepare(pictures: readonly string[], hasFailure = false) {
  const { records, run, readImages } = await changedCards(pictures, { hasFailure })
  const load = async (): Promise<RunRecord> => (await records.loadRun(run.id))!

  return {
    load,
    readImages,
    answer: (personId: string, choices: Choices, asked: readonly Asked[]) =>
      saveAnswer(
        records,
        run,
        Object.entries(choices).map(([story, decision]) => ({
          key: `${story}/default`,
          ...(story === BROKEN ? { part: "failure", decision: "accepted" } : { part: "image", decision })
        })),
        {
          reviewer: { name: personId, email: `${personId}@example.com` },
          submittedAt: "2026-01-01T00:00:00.000Z",
          note: ""
        },
        run,
        { personId, asked }
      ),
    takeBack: (personId: string, asked: readonly Asked[]) => takeAnswerBack(records, run, run, { personId, asked }),
    markFlaky: (storyId: string, isFlaky: boolean, asked: readonly Asked[]) =>
      saveSharedFlakyMark(records, run, { storyIds: [storyId], isFlaky }, run, asked),
    /** Whether the baselines say how the story fails. */
    isFailureSaved: async () => (await records.loadBaselines(run))?.entries[`${BROKEN}/default`]?.failure !== undefined,
    settle: (asked: readonly Asked[]) => saveSettled(records, run, run, asked)
  }
}

function expectAnswer(expected: Expected, asked: readonly Asked[], { personId, choices }: Required<Answered>): void {
  const before = expected.said.get(personId)
  const said = { ...before, ...choices }
  const isOptional = asked.some((person) => person.personId === personId && person.isOptional)
  expected.said.set(personId, said)

  // All that one person says in a row is one answer. What an optional reviewer rejects is only an opinion.
  if (!(isOptional && says(said, "rejected")) && expected.last?.personId !== personId) {
    expected.last = { personId, choices: before }
  }
}

/** Everything since they last came to the run goes. A rejection from before someone else's answer goes with all they said. */
function expectTakenBack(expected: Expected, personId: string): void {
  const before = expected.last?.personId === personId ? expected.last.choices : undefined
  const isStillRejected = says(expected.said.get(personId), "rejected") && says(before, "rejected")

  if (before && !isStillRejected) {
    expected.said.set(personId, before)
  } else {
    expected.said.delete(personId)
  }

  if (expected.last?.personId === personId) {
    expected.last = null
  }
}

/** A flaky picture needs no answer, and nobody's rejection of it counts anymore. */
function expectMark({ said, last, flaky, settled }: Expected, picture: string, isSaved: boolean): void {
  if (flaky.delete(picture)) {
    if (isSaved) {
      settled.add(picture)
    }

    return
  }

  flaky.add(picture)

  const drop = (choices: Choices): Choices =>
    choices[picture] === "rejected"
      ? Object.fromEntries(Object.entries(choices).filter(([name]) => name !== picture))
      : choices

  for (const [id, choices] of said) {
    said.set(id, drop(choices))
  }

  if (last?.choices) {
    last.choices = drop(last.choices)
  }
}

/** Plays one random order of answers. Returns what happened up to the first wrong result, or null when all was right. */
async function play(seed: number): Promise<string | null> {
  const chance = createChance(seed)
  const pictures = chance.happens(0.5) ? PICTURES : PICTURES.slice(0, 2)
  const hasFailure = chance.happens(0.3)
  const asked = chooseReviewers(chance)
  const { answer, isFailureSaved, load, markFlaky, readImages, takeBack } = await prepare(pictures, hasFailure)

  const expected: Expected = {
    said: new Map(),
    last: null,
    flaky: new Set(),
    settled: new Set(),
    savedBefore: new Set()
  }

  const story = [`asked: ${JSON.stringify(asked)}`]
  /** Marked at some time, so that it could be approved without everyone. */
  const marked = new Set<string>()

  for (let step = 0; step < STEPS; step += 1) {
    const personId = chance.pick(PEOPLE)
    const run = await load()

    if (chance.happens(0.25) && canTakeBack(run, personId)) {
      story.push(`${personId} takes back`)
      const before = await readImages()
      const isLast = expected.last?.personId === personId
      const wasSaved = isLast ? expected.savedBefore : new Set<string>()

      const isDone = async () =>
        isAgreed(expected, asked, pictures) &&
        (!hasFailure || (await isFailureSaved()) || acceptsFailure(expected, asked))

      const wasDone = await isDone()
      await takeBack(personId, asked)
      expectTakenBack(expected, personId)
      const after = await readImages()

      // Only the last answer takes something out of the baselines again.
      if (!isLast) {
        for (const picture of pictures.filter((name) => before[name] === "new")) {
          if (after[picture] !== "new") {
            return [...story, `${picture} is no longer in the baselines`].join("\n")
          }

          if (!isApprovedByAnyone(expected, asked, picture)) {
            expected.settled.add(picture)
          }
        }

        // Nobody can take back what someone else has settled.
        if (!wasDone && (await isDone())) {
          expected.last = null
        }
      }

      // The rejection that goes had taken it out of the baselines, where it was approved while it was flaky.
      for (const picture of marked) {
        const isBack = wasSaved.has(picture) || before[picture] === "old"

        if (isBack && after[picture] === "new" && !expected.flaky.has(picture)) {
          expected.settled.add(picture)
        }
      }
    } else if (chance.happens(0.15)) {
      const picture = chance.pick(pictures)
      story.push(`${picture} is ${expected.flaky.has(picture) ? "no longer " : ""}flaky`)
      marked.add(picture)
      const isKnown = !hasFailure || (await isFailureSaved())
      const isDone = () => isAgreed(expected, asked, pictures) && (isKnown || acceptsFailure(expected, asked))
      const wasDone = isDone()
      await markFlaky(picture, !expected.flaky.has(picture), asked)
      expectMark(expected, picture, (await readImages())[picture] === "new")

      // Nobody can take back what the mark has settled.
      if (isDone() && !wasDone) {
        expected.last = null
      }
    } else {
      const choices = chooseDecisions(chance, pictures, hasFailure && chance.happens(0.3))

      story.push(`${personId} says ${JSON.stringify(choices)}`)
      const before = await readImages()
      const { last } = expected
      await answer(personId, choices, asked)
      expectAnswer(expected, asked, { personId, choices })

      if (expected.last !== last) {
        expected.savedBefore = new Set(pictures.filter((picture) => before[picture] === "new"))
      }
    }

    const { answers = [], results, review } = await load()
    const images = await readImages()

    // Someone took it back or rejected it, so everyone has to approve it again.
    for (const picture of expected.settled) {
      if (images[picture] !== "new") {
        expected.settled.delete(picture)
      }
    }

    const isApproved = review !== null && results.every((result) => passes(result) && !result.heldApprovals)
    // One person is enough to record how a story fails. That then stays like everything else in the baselines.
    const isFailureKnown = !hasFailure || (await isFailureSaved())
    const isAccepted = isFailureKnown || acceptsFailure(expected, asked)
    const areSaved = pictures.every((picture) => expected.flaky.has(picture) || images[picture] === "new")
    const isRight = isApproved === (isAgreed(expected, asked, pictures) && isAccepted)

    // Nothing may stay in the baselines that nobody approves anymore.
    const isBacked = pictures.every(
      (picture) =>
        images[picture] !== "new" || expected.settled.has(picture) || isApprovedByAnyone(expected, asked, picture)
    )

    if (!isRight || !isBacked || (isApproved && !(areSaved && isFailureKnown))) {
      const verdicts = answers.map(({ personId: id, verdict }) => `${id}: ${verdict}`)

      return [...story, `approved: ${isApproved}`, ...verdicts, JSON.stringify(images)].join("\n")
    }
  }

  return null
}

const isApprovedByAnyone = ({ said }: Expected, asked: readonly Asked[], picture: string) =>
  PEOPLE.some(
    (id) =>
      said.get(id)?.[picture] === "accepted" &&
      !(asked.some(({ personId, isOptional }) => personId === id && isOptional) && says(said.get(id), "rejected"))
  )

const acceptsFailure = ({ said }: Expected, asked: readonly Asked[]) =>
  PEOPLE.some(
    (id) =>
      said.get(id)?.[BROKEN] &&
      !(asked.some(({ personId, isOptional }) => personId === id && isOptional) && says(said.get(id), "rejected"))
  )

describe("answers in any order", () => {
  // All orders in one test take too long on a slow computer.
  it.each(PARTS)(
    "approves a run as soon as everyone has last approved every picture, and never before (part %i)",
    async (part) => {
      const wrong: string[] = []

      for (let seed = part; seed < ORDERS; seed += PARTS.length) {
        const problem = await play(seed)

        if (problem) {
          wrong.push(`order ${seed}\n${problem}`)
        }
      }

      expect(wrong.join("\n\n")).toBe("")
    }
  )

  it("approves it when the last person whom it waited for leaves", async () => {
    const pictures = PICTURES.slice(0, 2)
    const asked = PEOPLE.map((personId) => ({ personId, isOptional: false }))
    const wrong: number[] = []

    for (let seed = 0; seed < ORDERS; seed += 1) {
      const chance = createChance(seed)
      const { answer, load, readImages, settle: end } = await prepare(pictures)

      const expected: Expected = {
        said: new Map(),
        last: null,
        flaky: new Set(),
        settled: new Set(),
        savedBefore: new Set()
      }

      for (let step = 0; step < 6; step += 1) {
        const answered = { personId: chance.pick(["ada", "ben"]), choices: chooseDecisions(chance, pictures) }
        await answer(answered.personId, answered.choices, asked)
        expectAnswer(expected, asked, answered)
      }

      const left = asked.slice(0, 2)
      const isOver = (await settle(sliceRun(await load()), left)) === "approved"
      await end(left)
      const isSaved = Object.values(await readImages()).every((image) => image === "new")

      if (isOver !== isAgreed(expected, left, pictures) || isSaved !== isOver) {
        wrong.push(seed)
      }
    }

    expect(wrong).toEqual([])
  })
})
