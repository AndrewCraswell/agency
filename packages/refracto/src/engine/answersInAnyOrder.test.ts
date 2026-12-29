import { describe, expect, it } from "vite-plus/test"
import type { Decision, RunRecord } from "../contracts/runRecord.ts"
import { changedCards } from "../fixtures/changedCards.ts"
import { canTakeBack, saveAnswer, saveSettled, settle, takeAnswerBack, type Asked } from "./answers.ts"

const PEOPLE = ["ada", "ben", "cleo"]
const PICTURES = ["card", "icon", "menu"]
const ORDERS = 1000
const STEPS = 14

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
}

/** The same numbers for the same seed, so that a failure can be repeated. */
function createChance(seed: number) {
  let state = seed + 1

  const next = () => {
    state = (state * 48_271) % 2_147_483_647

    return state / 2_147_483_647
  }

  return {
    happens: (share: number) => next() < share,
    pick: <T>(from: readonly T[]) => from[Math.floor(next() * from.length)]!
  }
}

type Chance = ReturnType<typeof createChance>

const says = (choices: Choices | undefined, decision: Decision) => Object.values(choices ?? {}).includes(decision)

/** Whether everyone who has to approve has last approved every picture. */
function isAgreed({ said }: Expected, asked: readonly Asked[], pictures: readonly string[]): boolean {
  const approves = (id: string, picture: string) => said.get(id)?.[picture] === "accepted"
  const optional = asked.flatMap(({ personId, isOptional }) => (isOptional ? [personId] : []))
  const needed = asked.flatMap(({ personId, isOptional }) => (isOptional ? [] : [personId]))
  // What an optional reviewer rejects is only an opinion. From anyone else, it counts.
  const counting = PEOPLE.filter((id) => !optional.includes(id) || !says(said.get(id), "rejected"))

  return (
    !counting.some((id) => says(said.get(id), "rejected")) &&
    // While nobody has to answer, one approval of each picture is enough.
    pictures.every((picture) =>
      needed.length > 0 ? needed.every((id) => approves(id, picture)) : counting.some((id) => approves(id, picture))
    )
  )
}

function chooseReviewers(chance: Chance): readonly Asked[] {
  const people = chance.happens(0.5) ? PEOPLE : PEOPLE.slice(0, 2)
  const asked = people.map((personId) => ({ personId, isOptional: chance.happens(0.2) }))

  return chance.happens(0.2) ? asked.slice(1) : asked
}

const chooseDecisions = (chance: Chance, pictures: readonly string[]): Choices => {
  if (chance.happens(0.4)) {
    return Object.fromEntries(pictures.map((picture) => [picture, "accepted"]))
  }

  const chosen = pictures.filter(() => chance.happens(0.6))
  const some = chosen.length > 0 ? chosen : [chance.pick(pictures)]

  return Object.fromEntries(some.map((picture) => [picture, chance.happens(0.65) ? "accepted" : "rejected"]))
}

async function prepare(pictures: readonly string[]) {
  const { records, run, readImages } = await changedCards(pictures)
  const load = async (): Promise<RunRecord> => (await records.loadRun(run.id))!

  return {
    load,
    readImages,
    answer: (personId: string, choices: Choices, asked: readonly Asked[]) =>
      saveAnswer(
        records,
        run,
        Object.entries(choices).map(([story, decision]) => ({ key: `${story}/default`, part: "image", decision })),
        {
          reviewer: { name: personId, email: `${personId}@example.com` },
          submittedAt: "2026-01-01T00:00:00.000Z",
          note: ""
        },
        run,
        { personId, asked }
      ),
    takeBack: (personId: string, asked: readonly Asked[]) => takeAnswerBack(records, run, run, { personId, asked }),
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

/** Everything since they last came to the run goes. An opinion from before someone else's answer just disappears. */
function expectTakenBack(expected: Expected, personId: string): void {
  const before = expected.last?.personId === personId ? expected.last.choices : undefined

  if (before) {
    expected.said.set(personId, before)
  } else {
    expected.said.delete(personId)
  }

  if (expected.last?.personId === personId) {
    expected.last = null
  }
}

/** Plays one random order of answers. Returns what happened up to the first wrong result, or null when all was right. */
async function play(seed: number): Promise<string | null> {
  const chance = createChance(seed)
  const pictures = chance.happens(0.5) ? PICTURES : PICTURES.slice(0, 2)
  const asked = chooseReviewers(chance)
  const { answer, load, readImages, takeBack } = await prepare(pictures)
  const expected: Expected = { said: new Map(), last: null }
  const story = [`asked: ${JSON.stringify(asked)}`]

  for (let step = 0; step < STEPS; step += 1) {
    const personId = chance.pick(PEOPLE)
    const run = await load()

    if (chance.happens(0.25) && canTakeBack(run, personId)) {
      story.push(`${personId} takes back`)
      await takeBack(personId, asked)
      expectTakenBack(expected, personId)
    } else {
      const choices = chooseDecisions(chance, pictures)
      story.push(`${personId} says ${JSON.stringify(choices)}`)
      await answer(personId, choices, asked)
      expectAnswer(expected, asked, { personId, choices })
    }

    const { answers = [], results, review } = await load()
    const images = await readImages()

    const isApproved =
      review !== null &&
      results.every(({ decisions, heldApprovals }) => decisions.image === "accepted" && !heldApprovals) &&
      pictures.every((picture) => images[picture] === "new")

    if (isApproved !== isAgreed(expected, asked, pictures)) {
      const verdicts = answers.map(({ personId: id, verdict }) => `${id}: ${verdict}`)

      return [...story, `approved: ${isApproved}`, ...verdicts, JSON.stringify(images)].join("\n")
    }
  }

  return null
}

describe("answers in any order", () => {
  it("approves a run as soon as everyone has last approved every picture, and never before", async () => {
    const wrong: string[] = []

    for (let seed = 0; seed < ORDERS; seed += 1) {
      const problem = await play(seed)

      if (problem) {
        wrong.push(`order ${seed}\n${problem}`)
      }
    }

    expect(wrong.join("\n\n")).toBe("")
  })

  it("approves it when the last person whom it waited for leaves", async () => {
    const pictures = PICTURES.slice(0, 2)
    const asked = PEOPLE.map((personId) => ({ personId, isOptional: false }))
    const wrong: number[] = []

    for (let seed = 0; seed < ORDERS; seed += 1) {
      const chance = createChance(seed)
      const { answer, load, readImages, settle: end } = await prepare(pictures)
      const expected: Expected = { said: new Map(), last: null }

      for (let step = 0; step < 6; step += 1) {
        const answered = { personId: chance.pick(["ada", "ben"]), choices: chooseDecisions(chance, pictures) }
        await answer(answered.personId, answered.choices, asked)
        expectAnswer(expected, asked, answered)
      }

      const left = asked.slice(0, 2)
      const isOver = settle(await load(), left) === "approved"
      await end(left)
      const isSaved = Object.values(await readImages()).every((image) => image === "new")

      if (isOver !== isAgreed(expected, left, pictures) || isSaved !== isOver) {
        wrong.push(seed)
      }
    }

    expect(wrong).toEqual([])
  })
})
