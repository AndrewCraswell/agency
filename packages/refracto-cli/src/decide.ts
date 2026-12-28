import { findClosestNames } from "@better-apps/refracto/closestNames"
import { CommandError } from "@better-apps/refracto/commandError"
import type { RunRecord, StoryResult } from "@better-apps/refracto/contracts/runRecord"
import { findPreviousComparison, saveDecisions, type ReviewDecision } from "@better-apps/refracto/engine/decisions"
import { describeUnavailable } from "@better-apps/refracto/engine/environmentChange"
import { isSetAside, needsReview } from "@better-apps/refracto/engine/gate"
import { isNamed } from "@better-apps/refracto/engine/namedStories"
import { plural } from "@better-apps/refracto/plural"
import { readGitDetails } from "@better-apps/refracto/project/processes"
import { uniqBy } from "es-toolkit"
import { checkRules, countNewIssues, ignoreNewIssues, listNewIssues, rejectNewIssues } from "./issues.ts"
import { loadProjectConfig, type ResolvedConfig } from "./openProject.ts"
import { describeMissingImages, print, printJson } from "./output.ts"

export interface DecisionFlags {
  all?: boolean
  json?: boolean
}

export interface IgnoreFlags extends DecisionFlags {
  reason?: string | undefined
  /** The rules that someone means, separated by commas. */
  rule?: string | undefined
}

interface Selection {
  config: ResolvedConfig
  run: RunRecord
  selected: readonly StoryResult[]
}

/** Approves images without prompts. */
export async function approve(names: readonly string[], flags: DecisionFlags): Promise<void> {
  const { all = false, json = false } = flags
  const selection = await selectResults(names, flags)
  const { selected } = selection
  const reviewable = selected.filter((result) => needsReview(result, "image"))
  const different = all ? reviewable.filter(looksDifferentAfterUpgrade) : []
  const uncompared = all ? reviewable.filter(isUncompared) : []
  const unstable = all ? reviewable.filter(isUnstableAndNew) : []
  const skipped = new Set([...different, ...uncompared, ...unstable])
  const chosen = reviewable.filter((result) => !skipped.has(result))
  await decideOnImages(selection, chosen, "accepted")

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
    print("Run `refracto review` to check the rest, or approve them by name.")
  }

  const undecided = selected.filter(
    (result) => needsReview(result, "violations") && result.decisions.violations === null
  )

  if (undecided.length > 0) {
    const stories = uniqBy(undecided, ({ storyId }) => storyId)
    print(
      `${plural(stories.length, "story has", "stories have")} new accessibility issues. ` +
        "To ignore them, use `refracto ignore`."
    )
  }

  if (json) {
    const skipFor = (reason: string, results: readonly StoryResult[]) =>
      results.map(({ key }) => ({ story: key, reason }))

    printJson({
      approved: chosen.map(({ key }) => key),
      skipped: [
        ...skipFor("looksDifferent", different),
        ...skipFor("notCompared", uncompared),
        ...skipFor("unstable", unstable),
        ...skipFor("flaky", selected.filter(isSetAside))
      ],
      openIssues: listIssues(undecided)
    })
  }
}

/** Ignores new accessibility issues without prompts. Nobody can do that without saying why. */
export async function ignore(names: readonly string[], flags: IgnoreFlags): Promise<void> {
  const why = readReason(flags)
  const selection = await selectResults(names, flags)
  const withIssues = selection.selected.filter((result) => needsReview(result, "violations"))
  checkRules(withIssues, readRules(flags) ?? listNewIssues(withIssues).map(({ rule }) => rule))
  await saveSelected(selection, ignoreNewIssues(withIssues, why))
  print(`Ignored ${countNewIssues(withIssues)}.`)

  if (flags.json) {
    printJson({ ignored: listIssues(withIssues), reason: why })
  }
}

/** Rejects stories without prompts: their images, and their new accessibility issues. */
export async function reject(names: readonly string[], flags: DecisionFlags): Promise<void> {
  const selection = await selectResults(names, flags)
  const withImages = selection.selected.filter((result) => needsReview(result, "image"))
  const withIssues = selection.selected.filter((result) => needsReview(result, "violations"))
  await decideOnImages(selection, withImages, "rejected", rejectNewIssues(withIssues))

  if (withIssues.length > 0) {
    print(`Rejected ${countNewIssues(withIssues)}.`)
  }

  if (flags.json) {
    printJson({ rejected: withImages.map(({ key }) => key), issues: listIssues(withIssues) })
  }
}

export function readReason({ reason }: Pick<IgnoreFlags, "reason">): string {
  const why = reason?.trim()

  if (!why) {
    throw new CommandError('Give a reason, such as `--reason "Fix is planned"`.', { code: "reasonNeeded" })
  }

  return why
}

/** Reads the rules that someone named. Without any, they mean every new issue. */
export function readRules({ rule }: Pick<IgnoreFlags, "rule">): string[] | null {
  const rules = rule
    ?.split(",")
    .map((name) => name.trim())
    .filter(Boolean)

  return rules && rules.length > 0 ? rules : null
}

export async function selectResults(names: readonly string[], flags: DecisionFlags): Promise<Selection> {
  checkNames(names, flags)
  const config = await loadProjectConfig()
  const run = await loadLatestRun(config)

  return { config, run, selected: flags.all ? run.results : findByName(run.results, names) }
}

/** Fails unless someone either named stories or asked for all of them. */
export function checkNames(names: readonly string[], { all = false }: Pick<DecisionFlags, "all">, options = ""): void {
  if (all && names.length > 0) {
    throw new CommandError("Use story names or --all, not both.", { code: "invalidOption" })
  }

  if (!all && names.length === 0) {
    throw new CommandError("Name the stories to decide on, or use --all.", {
      code: "namesNeeded",
      next: `refracto status${options} --json`
    })
  }
}

export async function saveSelected({ config, run }: Selection, decisions: readonly ReviewDecision[]): Promise<void> {
  await saveDecisions(config.records, run, decisions, await readGitDetails(process.cwd()))
}

async function decideOnImages(
  selection: Selection,
  chosen: readonly StoryResult[],
  decision: "accepted" | "rejected",
  otherDecisions: readonly ReviewDecision[] = []
): Promise<void> {
  await saveSelected(selection, [
    ...chosen.map(({ key }) => ({ key, part: "image" as const, decision })),
    ...otherDecisions
  ])
  print(`${decision === "accepted" ? "Approved" : "Rejected"} ${plural(chosen.length, "image")}.`)
  const flaky = selection.selected.filter(isSetAside)

  if (flaky.length > 0) {
    print(
      `Left out ${plural(flaky.length, "image of a flaky story", "images of flaky stories")}. They don't need a review.`
    )
  }
}

/** Names each new issue once for a story, however many of its modes have it. */
export function listIssues(results: readonly StoryResult[]) {
  return [...Map.groupBy(results, ({ storyId }) => storyId)].flatMap(([story, modes]) =>
    listNewIssues(modes).map(({ rule }) => ({ story, rule }))
  )
}

export async function loadLatestRun(config: ResolvedConfig): Promise<RunRecord> {
  const run = await config.records.loadRun()

  if (!run) {
    throw new CommandError("There is no run on this computer yet.", { code: "noRun", next: "refracto run" })
  }

  return run
}

export function looksDifferentAfterUpgrade(result: StoryResult): boolean {
  return findPreviousComparison(result)?.status === "different"
}

/** Whether nobody can see what changed, because the approved image wasn't on this machine during the run. */
export function isUncompared(result: StoryResult): boolean {
  const { outcome } = result

  const comparison =
    outcome.status === "captured" && outcome.visual.status === "changed"
      ? outcome.visual.comparison
      : findPreviousComparison(result)

  return comparison?.status === "unavailable"
}

/** Whether a new story looked different in its two captures, so either image could be the wrong one. */
export function isUnstableAndNew({ outcome }: StoryResult): boolean {
  return outcome.status === "captured" && outcome.visual.status === "new" && outcome.visual.unstable === true
}

/** Finds whole stories, for a decision that covers every mode. */
export function findStories(
  results: readonly StoryResult[],
  names: readonly string[],
  place?: { run: string; options: string }
): string[] {
  const found = findByName(results, names, place)
  const withMode = names.find((name) => !found.some(({ storyId }) => storyId === name))

  if (withMode !== undefined) {
    const { storyId } = found.find(({ key }) => key === withMode)!

    throw new CommandError(`This is always about every mode of a story. Use ${storyId}.`, { code: "invalidOption" })
  }

  return [...new Set(found.map(({ storyId }) => storyId))]
}

/** Finds results by story ID, which covers every mode, or by story ID and mode. */
export function findByName(
  results: readonly StoryResult[],
  names: readonly string[],
  { run, options } = { run: "The newest run", options: "" }
): StoryResult[] {
  const unknown = names.filter((name) => !results.some((result) => isNamed(result, [name])))

  if (unknown.length > 0) {
    // Someone who typed a mode wants a name with one.
    const known = results.map(({ key, storyId }) => (unknown[0]!.includes("/") ? key : storyId))
    const [closest] = unknown.length === 1 ? findClosestNames(unknown[0]!, known) : []
    const hint = closest ? `Did you mean ${closest}?` : "Use a story ID, such as button--primary."

    throw new CommandError(`${run} has no story named ${unknown.join(", ")}. ${hint}`, {
      code: "storyNotFound",
      next: `refracto status${options} --json`
    })
  }

  return results.filter((result) => isNamed(result, names))
}
