import { imagesIn } from "@better-apps/refracto/adapters/objectStorage"
import type { Decision, RunRecord } from "@better-apps/refracto/contracts/runRecord"
import { writeBlob } from "@better-apps/refracto/engine/blobs"
import { createChance } from "@better-apps/refracto/fixtures/chance"
import { changedCards } from "@better-apps/refracto/fixtures/changedCards"
import { memoryObjects } from "@better-apps/refracto/fixtures/memoryObjects"
import { hashBytes } from "@better-apps/refracto/hash"
import { createLocalSource } from "@better-apps/refracto/review/local/createLocalSource"
import { PNG } from "pngjs"
import { expect, it } from "vite-plus/test"
import { approveThere, rejectThere, takeBackThere } from "./decideInDashboard.ts"
import { prepareProject } from "./fixtures/dashboard.ts"
import { memoryReviewers } from "./fixtures/memoryReviewers.ts"

const NAMES = { ada: "Ada", ben: "Ben", cleo: "Cleo" }
const PEOPLE = ["ada", "ben", "cleo"] as const
const PICTURES = ["card", "icon"]
const ORDERS = 10
const STEPS = 10

/** Whoever decided last, and what they had said before that. Empty once it is taken back. */
interface Last {
  personId?: string
  before?: Said | undefined
}

type Said = Readonly<Record<string, Decision>>

const picture = PNG.sync.write(new PNG({ width: 40, height: 20 }))

/** Ada and Ben have to review the run. Cleo can, too. */
async function prepare() {
  const { dashboard, keys, clearOutput } = await prepareProject()
  const { records, run } = await changedCards(PICTURES, { oldImage: hashBytes(picture) })
  // With its ID, the commands don't ask git, which takes the most time.
  const shop = { id: "shop", name: "Shop", folder: "" }
  dashboard.lists.set("/api/projects?text=shop", [{ name: "Contoso", projects: [], teams: [{ projects: [shop] }] }])
  const blobs = imagesIn(memoryObjects())
  await writeBlob(blobs, picture)
  const openReviewers = memoryReviewers(NAMES)
  await openReviewers("ada").save(
    { ...run, storyCount: PICTURES.length },
    { personIds: ["ada", "ben"], isOptional: false }
  )

  return {
    keys,
    here: { run: run.id, project: "shop" },
    clearOutput,
    load: async (): Promise<RunRecord> => (await records.loadRun(run.id))!,
    signInAs: (id: (typeof PEOPLE)[number]) => {
      dashboard.source = createLocalSource({
        project: "shop",
        projectDir: ".",
        configFile: null,
        blobs,
        records,
        readCheckout: async ({ branch, commit }) => ({ branch, commit }),
        me: { name: NAMES[id], email: `${id}@contoso.com` },
        findStorybook: async () => ({ state: "missing" }),
        reviewers: openReviewers(id)
      })
    }
  }
}

const isRejection = (choices: Said = {}) => Object.values(choices).includes("rejected")

/** What each person has decided themself, by picture. */
const readSaid = ({ answers = [] }: RunRecord): Readonly<Record<string, Said>> =>
  Object.fromEntries(
    answers.map(({ personId, decisions }) => [
      personId,
      Object.fromEntries(
        Object.entries(decisions).flatMap(([key, { image }]) => (image ? [[key.split("/")[0]!, image]] : []))
      )
    ])
  )

it("saves what each person says, whatever the others said before", { timeout: 120_000 }, async () => {
  for (let seed = 0; seed < ORDERS; seed += 1) {
    const chance = createChance(seed)
    const { clearOutput, here, keys, load, signInAs } = await prepare()
    const said = new Map<string, Said>()
    const last: Last = {}
    const story: string[] = [`order ${seed}`]

    for (let step = 0; step < STEPS; step += 1) {
      const personId = chance.pick(PEOPLE)
      signInAs(personId)
      clearOutput()

      const isLast = last.personId === personId
      const hasRejected = isRejection(said.get(personId))

      if ((isLast || hasRejected) && chance.happens(0.4)) {
        story.push(`${personId} takes back`)
        await takeBackThere(here, keys)

        // A rejection takes an earlier one with it.
        if (isLast && last.before && !(hasRejected && isRejection(last.before))) {
          said.set(personId, last.before)
        } else {
          said.delete(personId)
        }

        // Nobody can take back what someone else has settled.
        if (isLast || (await load()).review?.reviewer) {
          delete last.personId
        }
      } else {
        const names = chance.happens(0.5) ? PICTURES : [chance.pick(PICTURES)]
        const decision = chance.happens(0.6) ? "accepted" : "rejected"
        const before = said.get(personId)
        story.push(`${personId} says ${names.join(" and ")} ${decision}`)
        await (decision === "accepted" ? approveThere(names, here, keys) : rejectThere(names, here, keys))
        said.set(personId, { ...before, ...Object.fromEntries(names.map((name) => [name, decision])) })

        // Saying the same again is no new answer, so the one before can still be taken back.
        const isNew = names.some((name) => before?.[name] !== decision)

        if (isNew && last.personId !== personId) {
          Object.assign(last, { personId, before })
        }
      }

      const run = await load()
      const all = [...said.values()].flatMap((choices) => Object.values(choices))
      const isAgreed = ["ada", "ben"].every((id) => PICTURES.every((name) => said.get(id)?.[name] === "accepted"))

      const isApproved =
        run.review !== null &&
        run.results.every(({ decisions, heldApprovals }) => decisions.image === "accepted" && !heldApprovals)

      // With what happened so far, so that a failure can be repeated.
      expect({ story, said: readSaid(run), isApproved }).toEqual({
        story,
        said: Object.fromEntries(said),
        isApproved: isAgreed && !all.includes("rejected")
      })
    }
  }
})
