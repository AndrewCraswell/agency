import path from "node:path"
import type { RunSummary } from "@better-apps/refracto/contracts/reporter"
import type { ImageComparison, RunRecord, StoryResult, VisualResult } from "@better-apps/refracto/contracts/runRecord"
import type { SlicedRun } from "@better-apps/refracto/contracts/slicedRun"
import { gatherEnvironmentChange } from "@better-apps/refracto/engine/environmentChange"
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
import { headOf, readSlices } from "@better-apps/refracto/slicedRun"
import { commonCommit, describeUnchangedSince } from "@better-apps/refracto/unchangedResults"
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

function shortList() {
  const items: string[] = []
  let total = 0

  return {
    add(more: readonly string[]) {
      total += more.length
      items.push(...more.slice(0, LIST_LIMIT - items.length))
    },
    get total() {
      return total
    },
    items,
    print(heading: string, rest?: { items: string[]; total: number }) {
      printList(heading, [...items, ...(rest?.items ?? [])], total + (rest?.total ?? 0))
    }
  }
}

export async function printRun(slices: SlicedRun, summary: RunSummary, reportFiles: readonly string[]) {
  const run = headOf(slices)
  const facts = gatherNotes(run)
  const failed = shortList()
  const changed = shortList()
  const unstable = shortList()
  const newStories = shortList()
  const removed = shortList()
  const accessibility = shortList()
  const retried = shortList()
  const flaky = shortList()
  const known = shortList()

  for await (const [slice] of readSlices(slices)) {
    facts.add(slice)

    const captured = slice.results.flatMap((result) =>
      result.outcome.status === "captured" ? [{ result, ...result.outcome }] : []
    )

    failed.add(describeFailures(slice.results.filter(hasNewFailure)))
    changed.add(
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
    unstable.add(added.flatMap(({ label, note }) => (note ? [`${label}\n    ${note}`] : [])))
    newStories.add(added.flatMap(({ label, note }) => (note ? [] : [label])))
    removed.add(slice.results.flatMap((result) => (result.outcome.status === "removed" ? [storyLabel(result)] : [])))
    accessibility.add(
      slice.results.flatMap((result) => {
        const problem = describeAccessibility(result)

        return problem === null ? [] : [`${storyLabel(result)}\n    ${problem}`]
      })
    )
    retried.add(
      captured.flatMap(({ result, visual }) =>
        visual.status === "unchanged" && visual.unstable ? [storyLabel(result)] : []
      )
    )

    flaky.add(
      slice.results.filter(isSetAside).map((result) => `${storyLabel(result)}\n    ${describeSetAside(result)}`)
    )
    known.add(describeFailures(slice.results.filter(hasKnownFailure)))
  }

  const { environmentChange, notes, outdated } = facts.finish()

  if (environmentChange) {
    print("\n" + environmentChange)
  }

  failed.print(colors.red("Failed"))
  changed.print(colors.yellow("Changed"))
  unstable.print(colors.cyan("New"), newStories)
  removed.print(colors.yellow("Removed"))
  accessibility.print(colors.red("Accessibility"))
  retried.print(colors.dim("Unstable, but matched on a second try"))
  flaky.print(colors.dim("Flaky, so these don't need a review"))
  known.print(colors.dim("Already failing on main"))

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

  for (const note of notes) {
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

  if (outdated) {
    print(`Run ${colors.bold(outdated.command)} to ${outdated.reason}`)
  }
}

/** Lists what can make the results of a run surprising. */
export function gatherNotes(run: RunRecord) {
  const environment = gatherEnvironmentChange(run)
  let missing: string | null = null
  let since: string | undefined
  let skipped = 0
  let outdated = false
  let failing = false

  const hosts =
    run.externalHosts.length > 0
      ? "Stories loaded files from other hosts, which can make captures unrepeatable: " +
        run.externalHosts.join(", ") +
        "."
      : null

  return {
    add(slice: RunRecord) {
      environment.add(slice)
      missing ??= describeMissingImages(slice.results)

      for (const result of slice.results) {
        if (result.unchangedSince !== undefined) {
          since = commonCommit(since, result.unchangedSince)
          skipped++
        }

        if (isOnMain(run) && isRecordOutdated(result)) {
          outdated = true
          failing ||= result.outcome.status === "failed"
        }
      }
    },
    finish: () => ({
      environmentChange: environment.finish(),
      notes: [
        since === undefined ? null : describeUnchangedSince(since, skipped),
        missing,
        describeUnreachableHosts(run) ?? hosts
      ].filter((note) => note !== null),
      outdated: outdated
        ? {
            command: "refracto failures record --all",
            reason: failing
              ? "record what fails on main, so that it doesn't block other branches."
              : "take the stories that no longer fail on main off the list."
          }
        : null
    })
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

export function printList(heading: string, items: readonly string[], total = items.length): void {
  if (items.length === 0) {
    return
  }

  print(`\n${colors.bold(heading)}`)

  for (const item of shortenList(items, total)) {
    print(`  ${item}`)
  }
}

/** Keeps a list of stories short enough to read, and says how many it leaves out. */
export function shortenList(items: readonly string[], total = items.length): string[] {
  const more = total - LIST_LIMIT
  const shown = items.slice(0, LIST_LIMIT)

  return more > 0 ? [...shown, colors.dim(`And ${plural(more, "more story", "more stories")}.`)] : shown
}

function firstLines(text: string): string {
  return text.trim().split("\n").slice(0, 3).join("\n    ")
}
