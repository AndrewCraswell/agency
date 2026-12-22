import path from "node:path"
import colors from "picocolors"
import type { RunSummary } from "../contracts/reporter.ts"
import type { ImageComparison, RunRecord, StoryResult, Violation } from "../contracts/runRecord.ts"
import { hasFailedAccessibility, hasNewViolations } from "../engine/gate.ts"

/** How many stories to list under one heading. The report files hold the full list. */
const LIST_LIMIT = 20

export function print(text = ""): void {
  process.stdout.write(`${text}\n`)
}

export function plural(count: number, singular: string, many = `${singular}s`): string {
  return `${count.toLocaleString("en-US")} ${count === 1 ? singular : many}`
}

export function formatSeconds(ms: number): string {
  return `${(ms / 1000).toFixed(1)} seconds`
}

export function storyLabel({ title, name, mode }: StoryResult): string {
  return `${name ? `${title} / ${name}` : title} (${mode})`
}

export function describeComparison(comparison: ImageComparison): string {
  if (comparison.status === "same") {
    return "looks the same"
  }

  if (comparison.status === "unavailable") {
    return "the approved image isn't on this machine, so there is nothing to compare"
  }

  const { differentPixels, totalPixels, sizeChanged } = comparison
  const percent = (differentPixels / totalPixels) * 100
  const share = percent < 0.01 ? "under 0.01%" : `${percent.toFixed(2)}%`

  return `${plural(differentPixels, "pixel")} differ (${share})${sizeChanged ? ", and the size changed" : ""}`
}

export function describeViolation({ rule, impact, help, helpUrl, elements }: Violation): string {
  const targets = elements.map(({ target }) => `  ${target}`)

  return [`${rule} (${impact}): ${help}`, `  ${helpUrl}`, ...targets].join("\n")
}

/** Explains why stories that were approved before need review again after the browser or system changed. */
export function describeEnvironmentChange({ environment, results }: RunRecord): string | null {
  const compared = results.flatMap(({ outcome }) =>
    outcome.status === "captured" && outcome.visual.status === "new" && outcome.visual.previous
      ? [outcome.visual.previous]
      : []
  )

  if (compared.length === 0) {
    return null
  }

  const count = (status: ImageComparison["status"]) =>
    compared.filter(({ comparison }) => comparison.status === status).length
  const versions = new Set(compared.map((previous) => previous.environment.browserVersion))
  versions.delete(environment.browserVersion)
  const sentences = [
    versions.size === 0
      ? "The approved images come from an environment that draws pages differently, for example with other fonts."
      : `Chromium changed from ${[...versions].join(" and ")} to ${environment.browserVersion}.`,
    `${plural(count("same"), "story looks", "stories look")} the same as before.`,
    `${plural(count("different"), "story looks", "stories look")} different.`
  ]

  if (count("unavailable") > 0) {
    sentences.push(describeUnavailable(count("unavailable")))
  }

  return sentences.join(" ")
}

export function describeUnavailable(count: number): string {
  return `${plural(count, "story", "stories")} couldn't be compared, because the approved ${
    count === 1 ? "image isn't" : "images aren't"
  } on this machine.`
}

export function printRun(run: RunRecord, summary: RunSummary, reportFiles: readonly string[]): void {
  const captured = run.results.flatMap((result) =>
    result.outcome.status === "captured" ? [{ result, ...result.outcome }] : []
  )
  const environmentChange = describeEnvironmentChange(run)

  if (environmentChange) {
    print(`\n${environmentChange}`)
  }

  printList(
    colors.red("Failed"),
    run.results.flatMap((result) =>
      result.outcome.status === "failed" ? [`${storyLabel(result)}\n    ${firstLines(result.outcome.message)}`] : []
    )
  )
  printList(
    colors.yellow("Changed"),
    captured.flatMap(({ result, visual }) =>
      visual.status === "changed"
        ? [
            `${storyLabel(result)}\n    ${describeComparison(visual.comparison)}${
              visual.unstable ? ". Unstable: two captures of it disagreed" : ""
            }`
          ]
        : []
    )
  )
  printList(
    colors.cyan("New"),
    captured.flatMap(({ result, visual }) => (visual.status === "new" ? [storyLabel(result)] : []))
  )
  printList(
    colors.yellow("Removed"),
    run.results.flatMap((result) => (result.outcome.status === "removed" ? [storyLabel(result)] : []))
  )
  printList(
    colors.red("Accessibility"),
    captured.flatMap(({ result, accessibility }) => {
      if (accessibility.status === "failed") {
        return [`${storyLabel(result)}\n    The check didn't finish: ${firstLines(accessibility.message)}`]
      }

      if (accessibility.status === "off" || !(hasNewViolations(result) || hasFailedAccessibility(result))) {
        return []
      }

      const rules = accessibility.violations
        .filter(({ isNew }) => isNew || accessibility.strict)
        .map(({ rule, elements }) => `${rule} on ${plural(elements.length, "element")}`)

      return [`${storyLabel(result)}\n    ${rules.join(", ")}`]
    })
  )
  printList(
    colors.dim("Unstable, but matched on a second try"),
    captured.flatMap(({ result, visual }) =>
      visual.status === "unchanged" && visual.unstable ? [storyLabel(result)] : []
    )
  )

  const counts = [
    [summary.unchanged, "unchanged"],
    [summary.changed, "changed"],
    [summary.new, "new"],
    [summary.removed, "removed"],
    [summary.failed, "failed"]
  ] as const
  const outcome = counts
    .filter(([count]) => count > 0)
    .map(([count, label]) => `${count.toLocaleString("en-US")} ${label}`)
    .join(", ")

  print(`\n${plural(summary.total, "result")}: ${outcome}.`)

  if (run.externalHosts.length > 0) {
    print(
      `Stories loaded files from other hosts, which can make captures unrepeatable: ${run.externalHosts.join(", ")}.`
    )
  }

  for (const file of reportFiles) {
    print(colors.dim(`Report: ${path.relative(process.cwd(), file)}`))
  }

  if (summary.passed) {
    print(colors.green("\nNothing to review."))
  } else if (summary.changed + summary.new + summary.removed + summary.accessibilityFailures > 0) {
    print(`\nRun ${colors.bold("refracto review")} to go through the results.`)
  } else {
    print("\nFix the stories that failed, then run Refracto again.")
  }
}

function printList(heading: string, items: readonly string[]): void {
  if (items.length === 0) {
    return
  }

  print(`\n${colors.bold(heading)}`)

  for (const item of items.slice(0, LIST_LIMIT)) {
    print(`  ${item}`)
  }

  if (items.length > LIST_LIMIT) {
    print(colors.dim(`  And ${plural(items.length - LIST_LIMIT, "more story", "more stories")}.`))
  }
}

function firstLines(text: string): string {
  return text.trim().split("\n").slice(0, 3).join("\n    ")
}
