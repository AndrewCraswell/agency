import { expect, it } from "vite-plus/test"
import type { Decision } from "../../contracts/runRecord.ts"
import { createChance, type Chance } from "../../fixtures/chance.ts"
import { sharedRun } from "../../fixtures/sharedRun.ts"
import type { RunDetails, Verdict } from "../model.ts"
import type { ReviewSource } from "../source.ts"

const PEOPLE = ["ada", "ben", "cleo"]
const PICTURES = ["card", "icon"]
const ORDERS = 400

/** What the page of a run offers someone. */
async function look(source: ReviewSource, runId: string, personId: string) {
  const run = (await source.loadRun(runId))!
  const state = run.reviewers.find(({ person }) => person.name === personId)?.state ?? "waiting"
  const isOptional = run.outcome === "unchanged" && run.changes.length > 0

  return { run, state, canDecide: state === "waiting" && (run.outcome === "review" || isOptional) }
}

/** Decides on every picture that is still open for this person, like the page asks for. */
const submit = (source: ReviewSource, run: RunDetails, choose: () => Verdict) =>
  source.submitReview(run.id, {
    verdicts: Object.fromEntries(
      run.changes
        .map(
          ({ id, shots }) =>
            [
              id,
              Object.fromEntries(
                shots.filter(({ verdict }) => verdict === null).map(({ id: shot }) => [shot, choose()])
              )
            ] as const
        )
        .filter(([, byShot]) => Object.keys(byShot).length > 0)
    ),
    acceptedIssues: {},
    note: ""
  })

function chooseReviewers(chance: Chance) {
  const people = PEOPLE.slice(0, chance.pick([1, 2, 3]))

  return people.map((personId) => ({ personId, isOptional: chance.happens(0.2) }))
}

function choosePictures(chance: Chance): Readonly<Record<string, Decision>> {
  const names = chance.happens(0.5) ? PICTURES : [chance.pick(PICTURES)]

  return Object.fromEntries(names.map((name) => [name, chance.happens(0.6) ? "accepted" : "rejected"]))
}

/** Plays one random order, and then lets everyone agree. Returns what happened if someone couldn't, or null. */
async function play(seed: number): Promise<string | null> {
  const chance = createChance(seed)
  const asked = chooseReviewers(chance)
  const { answer, markFlaky, openAs, run } = await sharedRun(asked, { pictures: PICTURES })
  const sources = new Map(PEOPLE.map((personId) => [personId, openAs(personId)]))
  const story = [`order ${seed}, asked: ${JSON.stringify(asked)}`]
  const steps = chance.pick([1, 2, 3, 4, 5, 6, 7, 8])

  for (let step = 0; step < steps; step += 1) {
    const personId = chance.pick(PEOPLE)
    const source = sources.get(personId)!
    const seen = await look(source, run.id, personId)

    if (seen.run.canChangeReview && chance.happens(0.4)) {
      story.push(`${personId} takes back`)
      await source.withdrawReview(run.id)
    } else if (chance.happens(0.15)) {
      const picture = chance.pick(PICTURES)
      const isFlaky = chance.happens(0.6)
      story.push(`${picture} is ${isFlaky ? "" : "not "}flaky`)
      await markFlaky(picture, isFlaky)
    } else if (seen.canDecide && chance.happens(0.6)) {
      const verdict = chance.pick(["approved", "rejected"] as const)
      story.push(`${personId} submits ${verdict}`)
      await submit(source, seen.run, () => verdict)
    } else {
      const choices = choosePictures(chance)
      story.push(`${personId} says ${JSON.stringify(choices)} in the terminal`)
      await answer(personId, choices)
    }
  }

  // Nobody's rejection may stand in the way, so whoever rejected something changes their mind first.
  for (const [personId, source] of sources) {
    const { run: seen, state } = await look(source, run.id, personId)

    if (state === "rejected") {
      if (!seen.canChangeReview) {
        return [...story, `${personId} can’t change their rejection`].join("\n")
      }

      await source.withdrawReview(run.id)
    }
  }

  const needed = asked.filter(({ isOptional }) => !isOptional).map(({ personId }) => personId)

  for (const personId of needed.length > 0 ? needed : ["ada"]) {
    const { canDecide, run: seen } = await look(sources.get(personId)!, run.id, personId)

    if (canDecide) {
      await submit(sources.get(personId)!, seen, () => "approved")
    }
  }

  const { run: ended } = await look(sources.get("ada")!, run.id, "ada")
  const isOver = ended.outcome === "approved" || ended.outcome === "unchanged"
  const states = ended.reviewers.map(({ person, state }) => `${person.name}: ${state}`)

  return isOver ? null : [...story, `outcome: ${ended.outcome}`, ...states].join("\n")
}

it("lets everyone agree with what the dashboard offers them, whatever happened before", async () => {
  const wrong: string[] = []

  for (let seed = 0; seed < ORDERS; seed += 1) {
    const problem = await play(seed)

    if (problem) {
      wrong.push(problem)
    }
  }

  expect(wrong.join("\n\n")).toBe("")
}, 60_000)
