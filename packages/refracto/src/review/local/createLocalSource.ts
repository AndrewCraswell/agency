import path from "node:path"
import type { BlobStore } from "../../contracts/blobStore.ts"
import type { RecordStore } from "../../contracts/recordStore.ts"
import type { Author } from "../../contracts/runRecord.ts"
import { readBlob } from "../../engine/blobs.ts"
import { saveDecisions, saveReview, type Checkout } from "../../engine/decisions.ts"
import type { Person, SavedStorybook } from "../model.ts"
import { notImplemented } from "../notImplemented.ts"
import type { ReviewSource } from "../source.ts"
import { describeAccessibility } from "./describeAccessibility.ts"
import { describeComponent, listComponents } from "./describeComponents.ts"
import { describeModes } from "./describeMode.ts"
import { describePerson, describeRun, summarizeForReview } from "./describeRun.ts"
import { describeStory } from "./describeStory.ts"
import { findMainRun } from "./findOpenViolations.ts"
import { createPictureFinder } from "./pictures.ts"
import { toDecisions } from "./toDecisions.ts"
import { withoutHeldApprovals } from "./withoutHeldApprovals.ts"

/** Enough history for the eight weeks that the accessibility page shows, in a project that runs a few times a day. */
const MOST_RUNS = 200

export interface LocalSourceOptions {
  project: string
  projectDir: string
  /** Relative to the folder, or null when the project has none. */
  configFile: string | null
  blobs: BlobStore
  records: RecordStore
  /** Reads what git has checked out now, because that can change while the app is open. */
  readCheckout: () => Promise<Checkout>
  /** The person who uses this computer, from git. */
  me: Author | null
  /** Finds the last Storybook that Refracto built, because a new run can replace it while the app is open. */
  findStorybook: () => Promise<SavedStorybook | null>
}

/** Shows and reviews the runs that are saved on this computer. */
export function createLocalSource(options: LocalSourceOptions): ReviewSource {
  const { project, projectDir, blobs, records, readCheckout, findStorybook } = options
  const me: Person = options.me ? describePerson(options.me) : { id: "me", name: "You", email: null }
  const findPicture = createPictureFinder(blobs)
  const loadRuns = () => records.listRuns(MOST_RUNS)
  const loadApprovedState = async () => (await loadRuns()).map(withoutHeldApprovals)

  return {
    async loadProject() {
      const run = findMainRun(await loadRuns())
      const results = run?.results.filter(({ outcome }) => outcome.status !== "removed") ?? []

      return {
        name: project,
        me,
        storyCount: new Set(results.map(({ storyId }) => storyId)).size,
        screenshotCount: results.length,
        componentCount: new Set(results.map((result) => describeStory(result).id)).size,
        modes: run ? describeModes(run) : [],
        folder: path.resolve(projectDir),
        configFile: options.configFile,
        mainRunId: run?.id ?? null,
        storybook: await findStorybook(),
        settings: { ignoreBelowPercent: 0, flakyAfterRuns: null, blocksNewIssues: true }
      }
    },
    async listRuns() {
      const runs = await loadRuns()

      return Promise.all(runs.map((run) => summarizeForReview(run, me, findPicture)))
    },
    async loadRun(id) {
      const run = (await loadRuns()).find((candidate) => candidate.id === id)

      return run ? describeRun(run, me, findPicture) : null
    },
    async listComponents() {
      return listComponents(await loadApprovedState(), findPicture)
    },
    async loadComponent(id) {
      return describeComponent(await loadApprovedState(), id, findPicture)
    },
    async loadAccessibility() {
      return describeAccessibility(await loadApprovedState(), new Date(), findPicture)
    },
    listTeam: async () => notImplemented("team"),
    async readPicture(id) {
      // The ID comes from a web address and becomes part of a file path.
      return /^[\da-f]{64}$/.test(id) ? readBlob(blobs, id) : null
    },
    async submitReview(runId, submission) {
      const run = (await loadRuns()).find((candidate) => candidate.id === runId)

      if (!run) {
        throw new Error("This run isn’t on this computer any more.")
      }

      const review = {
        reviewer: options.me,
        submittedAt: new Date().toISOString(),
        note: submission.note,
        reasons: submission.acceptedIssues
      }
      const decisions = await toDecisions(run, submission, findPicture)
      const checkout = await readCheckout()
      // The terminal puts an accepted story in the baselines straight away, so rejecting it now takes it out again.
      const takenBack = decisions.filter(
        ({ key, part, decision }) =>
          decision === "rejected" &&
          run.results.some((result) => result.key === key && result.decisions[part] === "accepted")
      )
      const current = takenBack.length > 0 ? await saveDecisions(records, run, takenBack, checkout) : run
      await saveReview(records, current, decisions, review, checkout)
    },
    startRun: async () => notImplemented("startRun"),
    runAgain: async () => notImplemented("runAgain"),
    assignReviewer: async () => notImplemented("reviewers"),
    addComment: async () => notImplemented("comments"),
    resolveComment: async () => notImplemented("comments"),
    setFlaky: async () => notImplemented("flakyStories"),
    setAreaIgnored: async () => notImplemented("ignoredAreas"),
    invite: async () => notImplemented("invitations"),
    saveSettings: async () => notImplemented("projectSettings"),
    signIn: async () => notImplemented("signIn")
  }
}
