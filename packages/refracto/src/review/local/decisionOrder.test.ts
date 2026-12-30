import { isEqual } from "es-toolkit"
import { expect, it } from "vite-plus/test"
import type { Decision, RunRecord, Violation } from "../../contracts/runRecord.ts"
import type { SlicedRun } from "../../contracts/slicedRun.ts"
import { saveDecisions } from "../../engine/decisions.ts"
import { memoryRecords } from "../../fixtures/memoryRecords.ts"
import { contrast, createResult, createRun } from "../../fixtures/results.ts"
import { wholeSource } from "../../fixtures/wholeSource.ts"
import type { Verdict } from "../model.ts"
import type { ReviewSource } from "../source.ts"
import { createLocalSource } from "./createLocalSource.ts"

const PARTS = ["card image", "card violations", "icon image"] as const

type Part = (typeof PARTS)[number]

type Decisions = Partial<Record<Part, Decision>>

interface Step {
  name: string
  decisions: Decisions
  isInTerminal: boolean
  take(project: Project): Promise<SlicedRun | void>
}

interface Expected {
  decisions: Decisions
  /** The approvals that are in the baselines. */
  saved: readonly Part[]
}

/**
 * Says what a step should lead to, from the rules in docs/design.md under "The review app". It doesn't look at how the
 * code works, so that the two can disagree.
 */
function expectAfter(before: Expected, step: Step): Expected {
  const decisions = { ...before.decisions, ...step.decisions }
  const isAnythingRejected = Object.values(decisions).includes("rejected")

  const isSaved = (part: Part) =>
    // Nothing that is rejected or undecided is in the baselines.
    decisions[part] === "accepted" &&
    // A review that rejects anything adds nothing, and its approvals wait until nothing is rejected any more.
    (!isAnythingRejected ||
      // What was already saved stays, unless it is rejected itself.
      before.saved.includes(part) ||
      // The terminal saves its own decision straight away.
      (step.isInTerminal && part in step.decisions))

  return { decisions, saved: PARTS.filter(isSaved) }
}

const oldImage = "a".repeat(64)
const newImage = "b".repeat(64)

/** A story whose picture changed. */
function createStory(storyId: string, violations: readonly Violation[]) {
  return createResult({
    key: `${storyId}--default/default`,
    storyId: `${storyId}--default`,
    baseline: { image: oldImage, violations: {} },
    outcome: {
      status: "captured",
      content: null,
      visual: {
        status: "changed",
        image: newImage,
        baseline: oldImage,
        comparison: { status: "unavailable" },
        unstable: false
      },
      accessibility: {
        status: "checked",
        reused: false,
        strict: false,
        violations: violations.map((violation) => ({ ...violation, isNew: true }))
      }
    }
  })
}

// On the main branch, every violation counts as an open issue, whether or not someone accepted it.
const run: RunRecord = { ...createRun([createStory("card", [contrast]), createStory("icon", [])]), branch: "cards" }

const reasons = { [contrast.rule]: "The brand needs this color" }

interface Project {
  records: ReturnType<typeof memoryRecords>
  source: ReviewSource
}

function openProject(records: Project["records"]): Project {
  const source = createLocalSource({
    project: "shop",
    projectDir: ".",
    configFile: null,
    // Every picture is on this computer, so the app can approve all of them.
    blobs: { name: "memory", read: async () => new Uint8Array(24), write: async () => undefined },
    records,
    readCheckout: async () => run,
    me: null,
    findStorybook: async () => ({ state: "missing" })
  })

  return { records, source: wholeSource(source) }
}

function decideInTerminal(part: Part, decision: Decision): Step {
  const [story, kind] = part.split(" ")

  if (!story || (kind !== "image" && kind !== "violations")) {
    throw new Error("Invalid decision part")
  }

  const { command, choice } = describeCommand(story, kind, decision)

  return {
    name: `refracto ${command}`,
    decisions: { [part]: decision },
    isInTerminal: true,
    // The terminal may have read the run long ago, so it gets the run as it was at the start.
    take: ({ records }) => saveDecisions(records, run, [choice], run)
  }
}

function describeCommand(story: string, part: "image" | "violations", decision: Decision) {
  const key = `${story}--default/default`

  if (part === "image") {
    return { command: `${decision === "accepted" ? "accept" : "reject"} ${story}`, choice: { key, part, decision } }
  }

  return decision === "accepted"
    ? { command: `ignore ${story}`, choice: { key, part, decision, reasons } }
    : { command: `reject ${story} --issues`, choice: { key, part, decision } }
}

function submitReview(verdicts: Readonly<Record<string, Verdict>>): Step {
  const decided = PARTS.flatMap((part) => {
    const verdict = verdicts[part.split(" ")[0]!]

    return verdict ? [[part, verdict === "approved" ? "accepted" : "rejected"] as const] : []
  })

  return {
    name: `review (${Object.entries(verdicts)
      .map(([story, verdict]) => `${story} ${verdict}`)
      .join(", ")})`,
    decisions: Object.fromEntries(decided),
    isInTerminal: false,
    take: ({ source }) =>
      source.submitReview(run.id, {
        verdicts: Object.fromEntries(
          Object.entries(verdicts).map(([story, verdict]) => [`${story}--default`, { default: verdict }])
        ),
        // The app sends a reason with the story that it belongs to.
        acceptedIssues: verdicts["card"] ? { "card--default": reasons } : {},
        note: "Please check"
      })
  }
}

/** A review can also only ignore the issues, and leave the picture for later. */
const ignoreInReview: Step = {
  name: "review (card issues ignored)",
  decisions: { "card violations": "accepted" },
  isInTerminal: false,
  take: ({ source }) =>
    source.submitReview(run.id, { verdicts: {}, acceptedIssues: { "card--default": reasons }, note: "" })
}

const VERDICTS = ["approved", "rejected"] as const

const steps = [
  ...PARTS.flatMap((part) => (["accepted", "rejected"] as const).map((decision) => decideInTerminal(part, decision))),
  ignoreInReview,
  // The app leaves a story out of a review when it is set aside as flaky.
  ...VERDICTS.flatMap((card) => [
    submitReview({ card }),
    submitReview({ icon: card }),
    ...VERDICTS.map((icon) => submitReview({ card, icon }))
  ])
]

/** Describes what the saved run, the baselines, and the Components page say. */
async function readProject({ records, source }: Project) {
  const [saved, manifest, card, icon] = await Promise.all([
    records.loadRun(),
    records.loadBaselines(run),
    source.loadComponent("card"),
    source.loadComponent("icon")
  ])

  const pictureOf = (component: typeof card) => component?.stories[0]?.pictures["default"]?.url

  return {
    state: JSON.stringify([saved?.results, saved?.review !== null, manifest?.entries]),
    view: {
      decisions: saved?.results.map(({ decisions }) => decisions),
      baselines: manifest?.entries,
      components: [card, icon].map((component) => ({
        picture: pictureOf(component),
        versions: component?.versions.length,
        issues: component?.issueCount
      }))
    }
  }
}

function describeExpected({ decisions, saved }: Expected) {
  const cardImage = saved.includes("card image")
  const cardViolations = saved.includes("card violations")
  const iconImage = saved.includes("icon image")
  const showImage = (isNew: boolean) => (isNew ? newImage : oldImage)

  const showComponent = (isNew: boolean, issues: number) => ({
    picture: `/api/pictures/${showImage(isNew)}`,
    versions: isNew ? 1 : 0,
    issues
  })

  return {
    decisions: [
      { image: decisions["card image"] ?? null, violations: decisions["card violations"] ?? null },
      { image: decisions["icon image"] ?? null, violations: null }
    ],
    baselines: {
      "card--default/default": {
        image: showImage(cardImage),
        violations: cardViolations ? { [contrast.rule]: contrast.elements.length } : {}
      },
      "icon--default/default": { image: showImage(iconImage), violations: {} }
    },
    components: [showComponent(cardImage, cardViolations ? 1 : 0), showComponent(iconImage, 0)]
  }
}

it("saves what the design says, whatever order people decide in", async () => {
  const start = openProject(memoryRecords())
  await start.records.saveRun(run)
  await start.records.updateBaselines(
    run,
    run.results.map(({ key, baseline }) => ({ key, from: null, to: baseline }))
  )

  const reached = new Set<string>()

  const waiting: { project: Project; expected: Expected; order: readonly string[] }[] = [
    { project: start, expected: { decisions: {}, saved: [] }, order: [] }
  ]

  // Takes every step from every state that some order leads to, the shortest orders first. That covers longer orders too.
  for (const { project, expected: before, order } of waiting) {
    for (const step of steps) {
      const next = openProject(project.records.copy())
      const expected = expectAfter(before, step)
      const nextOrder = [...order, step.name]
      await step.take(next)
      const { state, view } = await readProject(next)

      if (!isEqual(view, describeExpected(expected))) {
        // Names the shortest order that goes wrong.
        throw new Error(
          `After ${nextOrder.join(", then ")}, expected\n${JSON.stringify(describeExpected(expected), null, 2)}\nbut got\n${JSON.stringify(view, null, 2)}`
        )
      }

      if (!reached.has(state)) {
        reached.add(state)
        waiting.push({ project: next, expected, order: nextOrder })
      }
    }
  }

  // Each of the three parts can be undecided, accepted, or rejected.
  expect(reached.size).toBeGreaterThan(3 ** PARTS.length)
})
