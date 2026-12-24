import { partition } from "es-toolkit"
import type { Decision, RunRecord, StoryResult } from "../contracts/runRecord.ts"
import { canRecordFailure, findPreviousComparison, saveDecisions } from "../engine/decisions.ts"
import { describeUnavailable } from "../engine/environmentChange.ts"
import { isSetAside, needsReview, type ReviewPart } from "../engine/gate.ts"
import { plural } from "../plural.ts"
import { loadConfig, type ResolvedConfig } from "./config.ts"
import { describeMissingImages, print } from "./output.ts"
import { readGitDetails } from "./processes.ts"

export interface DecideFlags {
  all?: boolean
  failures?: boolean
  violations?: boolean
}

/** Accepts or rejects results without prompts. Returns the exit code. */
export async function decide(decision: Decision, names: readonly string[], flags: DecideFlags): Promise<number> {
  if (flags.all ? names.length > 0 : names.length === 0) {
    throw new Error("Name the stories to decide on, or use --all.")
  }

  const config = await loadConfig(process.cwd())
  const run = await loadLatestRun(config)

  if (flags.failures) {
    await recordFailures(config, run, flags.all ? run.results : findByName(run.results, names))

    return 0
  }

  const part: ReviewPart = flags.violations ? "violations" : "image"
  const selected = flags.all ? run.results : findByName(run.results, names)
  const reviewable = selected.filter((result) => needsReview(result, part))
  const isBulkAccept = flags.all && decision === "accepted" && part === "image"
  const different = isBulkAccept ? reviewable.filter(looksDifferentAfterUpgrade) : []
  const uncompared = isBulkAccept ? reviewable.filter(isUncompared) : []
  const unstable = isBulkAccept ? reviewable.filter(isUnstableAndNew) : []
  const skipped = new Set([...different, ...uncompared, ...unstable])
  const chosen = reviewable.filter((result) => !skipped.has(result))

  await saveDecisions(
    config.records,
    run,
    chosen.map(({ key }) => ({ key, part, decision })),
    await readGitDetails(process.cwd())
  )

  const subject = part === "image" ? ["image", "images"] : ["story's violations", "stories' violations"]
  print(`${decision === "accepted" ? "Accepted" : "Rejected"} ${plural(chosen.length, subject[0]!, subject[1])}.`)

  const flaky = part === "image" ? selected.filter(isSetAside) : []

  if (flaky.length > 0) {
    print(
      `Left out ${plural(flaky.length, "image of a flaky story", "images of flaky stories")}. They don't need a review.`
    )
  }

  if (different.length > 0) {
    print(`${plural(different.length, "story looks", "stories look")} different in the new environment.`)
  }

  if (uncompared.length > 0) {
    print(describeUnavailable(uncompared.length))
  }

  const missingImages = describeMissingImages(uncompared)

  if (missingImages) {
    print(missingImages)
  }

  if (unstable.length > 0) {
    const subjects = plural(unstable.length, "new story is", "new stories are")
    print(`${subjects} unstable, because two captures disagreed.`)
  }

  if (chosen.length < reviewable.length) {
    print("Run `refracto review` to check the rest, or accept them by name.")
  }

  const withViolations = part === "image" ? selected.filter((result) => needsReview(result, "violations")).length : 0

  if (decision === "accepted" && withViolations > 0) {
    print(
      `${plural(withViolations, "story has", "stories have")} new accessibility violations. ` +
        "Add --violations to accept those."
    )
  }

  return 0
}

/** Makes the baselines say how these stories fail now, and which ones no longer do. */
async function recordFailures(config: ResolvedConfig, run: RunRecord, selected: readonly StoryResult[]): Promise<void> {
  const [failed, fixed] = partition(selected.filter(canRecordFailure), ({ outcome }) => outcome.status === "failed")
  await saveDecisions(
    config.records,
    run,
    [...failed, ...fixed].map(({ key }) => ({ key, part: "failure", decision: "accepted" })),
    await readGitDetails(process.cwd())
  )
  print(`Recorded ${plural(failed.length, "failure")}.`)

  if (fixed.length > 0) {
    print(
      `${plural(fixed.length, "story no longer fails", "stories no longer fail")}, so the list doesn't have them now.`
    )
  }

  if (failed.length + fixed.length > 0) {
    print("Commit the baselines, so that other branches get the same list.")
  }
}

export async function loadLatestRun(config: ResolvedConfig): Promise<RunRecord> {
  const run = await config.records.loadRun()

  if (!run) {
    throw new Error("There is no run to review. Start one with `refracto run`.")
  }

  return run
}

function looksDifferentAfterUpgrade(result: StoryResult): boolean {
  return findPreviousComparison(result)?.status === "different"
}

/** Whether nobody can see what changed, because the approved image wasn't on this machine during the run. */
function isUncompared(result: StoryResult): boolean {
  const { outcome } = result
  const comparison =
    outcome.status === "captured" && outcome.visual.status === "changed"
      ? outcome.visual.comparison
      : findPreviousComparison(result)

  return comparison?.status === "unavailable"
}

/** Whether a new story looked different in its two captures, so either image could be the wrong one. */
function isUnstableAndNew({ outcome }: StoryResult): boolean {
  return outcome.status === "captured" && outcome.visual.status === "new" && outcome.visual.unstable === true
}

/** Finds results by story ID, which covers every mode, or by story ID and mode. */
function findByName(results: readonly StoryResult[], names: readonly string[]): StoryResult[] {
  const unknown = names.filter((name) => !results.some(({ key, storyId }) => name === key || name === storyId))

  if (unknown.length > 0) {
    throw new Error(`The latest run has no story named ${unknown.join(", ")}. Use a story ID, such as button--primary.`)
  }

  return results.filter(({ key, storyId }) => names.includes(key) || names.includes(storyId))
}
