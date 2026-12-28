import path from "node:path"
import type { RunSummary } from "@better-apps/refracto/contracts/reporter"
import type {
  ImageComparison,
  RunRecord,
  StoryResult,
  Violation,
  VisualResult
} from "@better-apps/refracto/contracts/runRecord"
import { describeEnvironmentChange } from "@better-apps/refracto/engine/environmentChange"
import {
  hasFailedAccessibility,
  hasKnownFailure,
  hasNewFailure,
  hasNewViolations,
  hasPicture,
  isSetAside
} from "@better-apps/refracto/engine/gate"
import type { ImageDifference } from "@better-apps/refracto/engine/imageComparison"
import { isRecordOutdated } from "@better-apps/refracto/engine/knownFailures"
import { isOnMain } from "@better-apps/refracto/engine/mainBranch"
import { describeUnreachableHosts } from "@better-apps/refracto/engine/unreachableHosts"
import { formatShare } from "@better-apps/refracto/formatShare"
import { plural } from "@better-apps/refracto/plural"
import { describeUnchangedResults } from "@better-apps/refracto/unchangedResults"
import { colors } from "./colors.ts"
import { listBlockingIssues } from "./issues.ts"

/** How many stories to list under one heading. The report files hold the full list. */
const LIST_LIMIT = 20

let isStdoutForJson = false

/** Sends everything for people to standard error, so that a script finds nothing but JSON on standard output. */
export function keepOutputForJson(): void {
  isStdoutForJson = true
}

/** Where everything for people goes. */
export function findTextStream(): NodeJS.WriteStream {
  return isStdoutForJson ? process.stderr : process.stdout
}

export function print(text = ""): void {
  findTextStream().write(`${text}\n`)
}

export function printJson<Value>(value: Value): void {
  process.stdout.write(`${JSON.stringify(value, null, 2)}\n`)
}

export function formatSeconds(ms: number): string {
  return `${(ms / 1000).toFixed(1)} seconds`
}

export function storyLabel({ title, name, mode }: StoryResult): string {
  return `${name ? `${title} / ${name}` : title} (${mode})`
}

export function describeComparison(comparison: ImageComparison | ImageDifference): string {
  if (comparison.status === "same") {
    return "looks the same"
  }

  if (comparison.status === "unavailable") {
    return "the approved image isn't on this machine, so there is nothing to compare"
  }

  const { differentPixels, totalPixels, sizeChanged } = comparison
  const share = formatShare(differentPixels / totalPixels)

  return `${plural(differentPixels, "pixel")} differ (${share})${sizeChanged ? ", and the size changed" : ""}`
}

/**
 * Says how to get the approved images of changed stories back, or returns null when none is missing. It doesn't help
 * after a browser upgrade, because the new version can't draw the old images.
 */
export function describeMissingImages(results: readonly StoryResult[]): string | null {
  const isMissing = results.some(
    ({ outcome }) =>
      outcome.status === "captured" &&
      outcome.visual.status === "changed" &&
      outcome.visual.comparison.status === "unavailable"
  )

  return isMissing
    ? "To get a missing approved image back, run Refracto on a version without the change, such as main. Then run it here again."
    : null
}

/** Says how Refracto knows that a new or changed story is unstable, or returns null when it isn't. */
function describeUnstable(visual: Exclude<VisualResult, { status: "unchanged" }>): string | null {
  if (!visual.unstable) {
    return null
  }

  return visual.status === "changed" && visual.unstableInRun
    ? "Unstable: two captures of it disagreed in an earlier run"
    : "Unstable: two captures of it disagreed"
}

export function describeViolation({ rule, impact, help, helpUrl, elements }: Violation): string {
  const targets = elements.map(({ target }) => `  ${target}`)

  return [`${rule} (${impact}): ${help}`, `  ${helpUrl}`, ...targets].join("\n")
}

/** Says which rules a story breaks and has to be reviewed for, or returns null when there are none. */
export function describeAccessibility(result: StoryResult): string | null {
  const { outcome } = result

  if (outcome.status !== "captured" || !(hasNewViolations(result) || hasFailedAccessibility(result))) {
    return null
  }

  const { accessibility } = outcome

  if (accessibility.status !== "checked") {
    return accessibility.status === "failed" ? `The check didn't finish: ${firstLines(accessibility.message)}` : null
  }

  return listBlockingIssues(result)
    .map(({ rule, elements }) => `${rule} on ${plural(elements.length, "element")}`)
    .join(", ")
}

export function printRun(run: RunRecord, summary: RunSummary, reportFiles: readonly string[]): void {
  const captured = run.results.flatMap((result) =>
    result.outcome.status === "captured" ? [{ result, ...result.outcome }] : []
  )

  const environmentChange = describeEnvironmentChange(run)

  if (environmentChange) {
    print(`\n${environmentChange}`)
  }

  printList(colors.red("Failed"), describeFailures(run.results.filter(hasNewFailure)))
  printList(
    colors.yellow("Changed"),
    captured.flatMap(({ result, visual }) =>
      visual.status === "changed" && hasPicture(result, "changed")
        ? [
            `${storyLabel(result)}\n    ${[describeComparison(visual.comparison), describeUnstable(visual)]
              .filter((text) => text !== null)
              .join(". ")}`
          ]
        : []
    )
  )

  const added = captured.flatMap(({ result, visual }) =>
    visual.status === "new" && hasPicture(result, "new")
      ? [{ label: storyLabel(result), note: describeUnstable(visual) }]
      : []
  )

  // A first run can list hundreds of new stories, so the unstable ones come first. The rest may be cut off.
  printList(colors.cyan("New"), [
    ...added.flatMap(({ label, note }) => (note ? [`${label}\n    ${note}`] : [])),
    ...added.flatMap(({ label, note }) => (note ? [] : [label]))
  ])
  printList(
    colors.yellow("Removed"),
    run.results.flatMap((result) => (result.outcome.status === "removed" ? [storyLabel(result)] : []))
  )
  printList(
    colors.red("Accessibility"),
    run.results.flatMap((result) => {
      const problem = describeAccessibility(result)

      return problem === null ? [] : [`${storyLabel(result)}\n    ${problem}`]
    })
  )
  printList(
    colors.dim("Unstable, but matched on a second try"),
    captured.flatMap(({ result, visual }) =>
      visual.status === "unchanged" && visual.unstable ? [storyLabel(result)] : []
    )
  )

  printList(
    colors.dim("Flaky, so these don't need a review"),
    run.results.filter(isSetAside).map((result) => `${storyLabel(result)}\n    ${describeSetAside(result)}`)
  )
  printList(colors.dim("Already failing on main"), describeFailures(run.results.filter(hasKnownFailure)))

  const counts = [
    [summary.unchanged, "unchanged"],
    [summary.changed, "changed"],
    [summary.new, "new"],
    [summary.removed, "removed"],
    [summary.failed, "failed"],
    [summary.flaky, "flaky"],
    [summary.knownFailures, "already failing on main"]
  ] as const

  const outcome = counts
    .flatMap(([count, label]) => (count > 0 ? [`${count.toLocaleString("en-US")} ${label}`] : []))
    .join(", ")

  print(`\n${plural(summary.total, "result")}: ${outcome}.`)

  for (const note of listRunNotes(run)) {
    print(note)
  }

  for (const file of reportFiles) {
    print(colors.dim(`Report: ${path.relative(process.cwd(), file)}`))
  }

  if (summary.passed) {
    print(colors.green(run.onlyStories ? "\nNothing to review in these stories." : "\nNothing to review."))
  } else if (summary.changed + summary.new + summary.removed + summary.accessibilityFailures > 0) {
    print(`\nRun ${colors.bold("refracto review")} to go through the results.`)
  } else {
    print("\nFix the stories that failed, then run Refracto again.")
  }

  const named = describeNamedRun(run)

  if (named) {
    print(named)
  }

  const outdated = describeOutdatedRecord(run)

  if (outdated) {
    print(`Run ${colors.bold(outdated.command)} to ${outdated.reason}`)
  }
}

/** Lists what can make the results of a run surprising. */
export function listRunNotes(run: RunRecord): string[] {
  const hosts =
    run.externalHosts.length > 0
      ? `Stories loaded files from other hosts, which can make captures unrepeatable: ${run.externalHosts.join(", ")}.`
      : null

  return [
    describeUnchangedResults(run),
    describeMissingImages(run.results),
    describeUnreachableHosts(run) ?? hosts
  ].filter((note) => note !== null)
}

/** Says what to run when the recorded failures of main aren't the ones it has. Returns null when they are. */
export function describeOutdatedRecord(run: RunRecord): { command: string; reason: string } | null {
  const outdated = isOnMain(run) ? run.results.filter(isRecordOutdated) : []

  if (outdated.length === 0) {
    return null
  }

  return {
    command: "refracto failures record --all",
    reason: outdated.some(({ outcome }) => outcome.status === "failed")
      ? "record what fails on main, so that it doesn't block other branches."
      : "take the stories that no longer fail on main off the list."
  }
}

/** Says that a run was only about named stories, and how to check the rest. Returns null for a run of every story. */
export function describeNamedRun({ onlyStories }: RunRecord): string | null {
  return onlyStories
    ? `This run is only about the stories you named. Use ${colors.bold("refracto run")} to check every story.`
    : null
}

/** Says what a flaky story did this time. */
function describeSetAside({ outcome }: StoryResult): string {
  if (outcome.status === "failed") {
    return firstLines(outcome.message)
  }

  return outcome.status === "captured" && outcome.visual.status === "changed"
    ? describeComparison(outcome.visual.comparison)
    : "has no approved image here"
}

export function describeFailures(results: readonly StoryResult[]): string[] {
  return results.flatMap((result) =>
    result.outcome.status === "failed" ? [`${storyLabel(result)}\n    ${firstLines(result.outcome.message)}`] : []
  )
}

export function printList(heading: string, items: readonly string[]): void {
  if (items.length === 0) {
    return
  }

  print(`\n${colors.bold(heading)}`)

  for (const item of shortenList(items)) {
    print(`  ${item}`)
  }
}

/** Keeps a list of stories short enough to read, and says how many it leaves out. */
export function shortenList(items: readonly string[]): string[] {
  const more = items.length - LIST_LIMIT
  const shown = items.slice(0, LIST_LIMIT)

  return more > 0 ? [...shown, colors.dim(`And ${plural(more, "more story", "more stories")}.`)] : shown
}

function firstLines(text: string): string {
  return text.trim().split("\n").slice(0, 3).join("\n    ")
}
