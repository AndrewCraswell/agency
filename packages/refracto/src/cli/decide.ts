import type { Decision, ImageComparison, RunRecord, StoryResult } from "../contracts/runRecord.ts"
import { applyDecisions, findPreviousComparison, type ReviewDecision } from "../engine/decisions.ts"
import { needsReview, type ReviewPart } from "../engine/gate.ts"
import { loadConfig, type ResolvedConfig } from "./config.ts"
import { describeUnavailable, plural, print } from "./output.ts"

export interface DecideFlags {
  all?: boolean
  violations?: boolean
}

/** Accepts or rejects results without prompts. Returns the exit code. */
export async function decide(decision: Decision, names: readonly string[], flags: DecideFlags): Promise<number> {
  if (flags.all ? names.length > 0 : names.length === 0) {
    throw new Error("Name the stories to decide on, or use --all.")
  }

  const config = await loadConfig(process.cwd())
  const run = await loadLatestRun(config)
  const part: ReviewPart = flags.violations ? "violations" : "image"
  const selected = flags.all ? run.results : findByName(run.results, names)
  const reviewable = selected.filter((result) => needsReview(result, part))
  const isBulkAccept = flags.all && decision === "accepted" && part === "image"
  const countSkipped = (status: ImageComparison["status"]) =>
    isBulkAccept ? reviewable.filter((result) => findPreviousComparison(result)?.status === status).length : 0
  const different = countSkipped("different")
  const unavailable = countSkipped("unavailable")
  const chosen = isBulkAccept
    ? reviewable.filter((result) => (findPreviousComparison(result)?.status ?? "same") === "same")
    : reviewable

  await saveDecisions(
    config,
    run,
    chosen.map(({ key }) => ({ key, part, decision }))
  )

  const subject = part === "image" ? ["image", "images"] : ["story's violations", "stories' violations"]
  print(`${decision === "accepted" ? "Accepted" : "Rejected"} ${plural(chosen.length, subject[0]!, subject[1])}.`)

  if (different > 0) {
    print(`${plural(different, "story looks", "stories look")} different in the new environment.`)
  }

  if (unavailable > 0) {
    print(describeUnavailable(unavailable))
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

export async function loadLatestRun(config: ResolvedConfig): Promise<RunRecord> {
  const run = await config.records.loadRun()

  if (!run) {
    throw new Error("There is no run to review. Start one with `refracto run`.")
  }

  return run
}

/** Updates the baselines and the saved run together. Returns the updated run. */
export async function saveDecisions(
  config: ResolvedConfig,
  run: RunRecord,
  decisions: readonly ReviewDecision[]
): Promise<RunRecord> {
  const { run: decided, changes } = applyDecisions(run, decisions)
  const { project, branch, commit, environment } = run
  await config.records.updateBaselines({ project, branch, commit, environment }, changes)
  await config.records.saveRun(decided)

  return decided
}

/** Finds results by story ID, which covers every mode, or by story ID and mode. */
function findByName(results: readonly StoryResult[], names: readonly string[]): StoryResult[] {
  const unknown = names.filter((name) => !results.some(({ key, storyId }) => name === key || name === storyId))

  if (unknown.length > 0) {
    throw new Error(`The latest run has no story named ${unknown.join(", ")}. Use a story ID, such as button--primary.`)
  }

  return results.filter(({ key, storyId }) => names.includes(key) || names.includes(storyId))
}
