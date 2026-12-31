import path from "node:path"
import type { Reporter } from "../contracts/reporter.ts"
import type { AccessibilityResult, StoryResult, Violation, VisualResult } from "../contracts/runRecord.ts"
import type { SlicedRun } from "../contracts/slicedRun.ts"
import { readSlices } from "../slicedRun.ts"
import { nameCommit } from "../unchangedResults.ts"
import { writeFileSafely } from "./files.ts"

interface TestCase {
  className: string
  name: string
  seconds: number
  outcome: "passed" | "failed" | "skipped"
  message: string
  details: string
}

/** Writes `junit.xml`, with separate visual and accessibility tests for each story and mode. */
export function junit(): Reporter {
  return {
    name: "JUnit",
    async write(run, _summary, outputDir) {
      const file = path.join(outputDir, "junit.xml")
      await writeFileSafely(file, formatRun(run))

      return file
    }
  }
}

/** The tests that each suite makes of a result. */
const SUITES: readonly [name: string, toTests: (result: StoryResult) => readonly TestCase[]][] = [
  ["Visual", (result) => [toVisualTest(result)]],
  ["Accessibility", toAccessibilityTests]
]

/** Reads the run once for each suite, and once before for their totals, which come first in the file. */
async function* formatRun(run: SlicedRun): AsyncGenerator<string, void> {
  const totals = SUITES.map(() => ({ tests: 0, failures: 0, skipped: 0, seconds: 0 }))

  for await (const [{ results }] of readSlices(run)) {
    for (const [index, [, toTests]] of SUITES.entries()) {
      const total = totals[index]!

      for (const { outcome, seconds } of results.flatMap(toTests)) {
        total.tests += 1
        total.failures += outcome === "failed" ? 1 : 0
        total.skipped += outcome === "skipped" ? 1 : 0
        total.seconds += seconds
      }
    }
  }

  yield `<?xml version="1.0" encoding="UTF-8"?>\n<testsuites name="Refracto">\n`

  for (const [index, [name, toTests]] of SUITES.entries()) {
    const { seconds, ...counts } = totals[index]!
    yield `  <testsuite ${attributes({ name, ...counts, time: seconds.toFixed(3) })}>\n`

    for await (const [{ results }] of readSlices(run)) {
      yield results
        .flatMap(toTests)
        .map((test) => `${formatTest(test)}\n`)
        .join("")
    }

    yield "  </testsuite>\n"
  }

  yield "</testsuites>\n"
}

function toVisualTest(result: StoryResult): TestCase {
  const { isFlaky, outcome } = result
  const test = { ...describeTest(result), seconds: result.durationMs / 1000 }

  if (outcome.status === "failed") {
    const excuse = outcome.isKnown
      ? "The story already fails on main."
      : isFlaky && "The story didn't finish, but it is flaky."

    return excuse
      ? { ...test, outcome: "skipped", message: excuse, details: outcome.message }
      : { ...test, outcome: "failed", message: "The story didn't finish.", details: outcome.message }
  }

  if (outcome.status === "removed") {
    return { ...test, outcome: "failed", message: "The story was removed. Its removal needs approval.", details: "" }
  }

  const { visual } = outcome

  if (visual.status === "unchanged" && result.unchangedSince !== undefined) {
    return { ...test, ...describeSkipped(result.unchangedSince) }
  }

  if (visual.status === "unchanged") {
    return {
      ...test,
      outcome: "passed",
      message: visual.unstable ? "The first capture didn't match. A second one did." : "",
      details: ""
    }
  }

  if (isFlaky) {
    return { ...test, outcome: "skipped", message: "The image changed, but the story is flaky.", details: "" }
  }

  if (visual.status === "new") {
    return {
      ...test,
      outcome: "failed",
      message: "The story is new. Its image needs approval.",
      details: describeUnstable(visual)
    }
  }

  const { comparison } = visual

  const difference =
    comparison.status === "different" ? `${comparison.differentPixels} of ${comparison.totalPixels} pixels differ.` : ""

  return {
    ...test,
    outcome: "failed",
    message: "The image changed.",
    details: [difference, describeUnstable(visual)].filter(Boolean).join(" ")
  }
}

function describeUnstable(visual: Exclude<VisualResult, { status: "unchanged" }>): string {
  if (!visual.unstable) {
    return ""
  }

  return visual.status === "changed" && visual.unstableInRun
    ? "Unstable: two captures of it disagreed in an earlier run."
    : "Unstable: two captures of it disagreed."
}

function toAccessibilityTests(result: StoryResult): TestCase[] {
  if (result.outcome.status !== "captured") {
    return []
  }

  const { unchangedSince, outcome } = result
  const check = describeAccessibility(outcome.accessibility)

  return [
    {
      ...describeTest(result),
      seconds: 0,
      ...(unchangedSince !== undefined && check.outcome === "passed" ? describeSkipped(unchangedSince) : check)
    }
  ]
}

function describeSkipped(commit: string): Pick<TestCase, "outcome" | "message" | "details"> {
  return {
    outcome: "skipped",
    message: `The story wasn't captured, because nothing that it loads has changed since ${nameCommit(commit)}.`,
    details: ""
  }
}

function describeAccessibility(accessibility: AccessibilityResult): Pick<TestCase, "outcome" | "message" | "details"> {
  if (accessibility.status === "off") {
    return { outcome: "skipped", message: "", details: "" }
  }

  if (accessibility.status === "failed") {
    return { outcome: "failed", message: "The accessibility check didn't finish.", details: accessibility.message }
  }

  const { strict, violations } = accessibility
  const blocking = violations.filter(({ isNew }) => strict || isNew)

  if (blocking.length > 0) {
    return {
      outcome: "failed",
      message: `${strict ? "Accessibility issues" : "New accessibility issues"}: ${blocking.length}`,
      details: blocking.map(formatViolation).join("\n\n")
    }
  }

  return {
    outcome: "passed",
    message: violations.length > 0 ? `Ignored issues:\n${violations.map(formatViolation).join("\n\n")}` : "",
    details: ""
  }
}

function formatViolation({ rule, impact, help, helpUrl, elements }: Violation): string {
  const targets = elements.map(({ target }) => `  ${target}`)

  return [`${rule} (${impact}): ${help}`, `  ${helpUrl}`, ...targets].join("\n")
}

function describeTest({ title, name, mode }: StoryResult): Pick<TestCase, "className" | "name"> {
  return { className: title, name: name ? `${name} (${mode})` : `(${mode})` }
}

function formatTest({ className, name, seconds, outcome, message, details }: TestCase): string {
  const start = `    <testcase ${attributes({ classname: className, name, time: seconds.toFixed(3) })}`

  if (outcome === "failed") {
    return `${start}><failure ${attributes({ message })}>${escapeXml(details)}</failure></testcase>`
  }

  if (outcome === "skipped") {
    return message
      ? `${start}><skipped ${attributes({ message })}>${escapeXml(details)}</skipped></testcase>`
      : `${start}><skipped/></testcase>`
  }

  return message ? `${start}><system-out>${escapeXml(message)}</system-out></testcase>` : `${start}/>`
}

function attributes(values: Record<string, string | number>): string {
  return Object.entries(values)
    .map(([name, value]) => `${name}="${escapeXml(String(value))}"`)
    .join(" ")
}

function escapeXml(text: string): string {
  return (
    text
      // XML doesn't allow most control characters, even escaped. Error messages can contain terminal color codes.
      // oxlint-disable-next-line no-control-regex
      .replaceAll(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("\n", "&#10;")
  )
}
