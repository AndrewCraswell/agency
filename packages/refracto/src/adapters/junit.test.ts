import { readFile } from "node:fs/promises"
import { expect, it } from "vite-plus/test"
import { testReporter } from "../contract-tests/reporterContract.ts"
import type { StoryResult } from "../contracts/runRecord.ts"
import { capturedOutcome, contrast, createResult, createRun, passedSummary } from "../fixtures/results.ts"
import { createTemporaryFolder } from "../fixtures/temporaryFolder.ts"
import { sliceRun } from "../slicedRun.ts"
import { junit } from "./junit.ts"

testReporter("junit", junit(), createTemporaryFolder)

async function report(...results: StoryResult[]): Promise<string> {
  const run = createRun(results)

  return readFile(await junit().write(sliceRun(run), passedSummary, await createTemporaryFolder()), "utf8")
}

it.each([undefined, "7de85d5aa0c1"])(
  "reports a visual change and a new violation as separate failures with source %s",
  async (unchangedSince) => {
    const xml = await report(
      createResult({
        unchangedSince,
        outcome: {
          status: "captured",
          content: null,
          visual: {
            status: "changed",
            image: "new",
            baseline: "old",
            comparison: {
              status: "different",
              differentPixels: 12,
              totalPixels: 100,
              sizeChanged: false,
              areas: [],
              diffImage: "d"
            },
            unstable: false
          },
          accessibility: {
            status: "checked",
            reused: false,
            strict: false,
            violations: [{ ...contrast, isNew: true }]
          }
        }
      })
    )

    expect(xml).toContain('<testsuite name="Visual" tests="1" failures="1" skipped="0"')
    expect(xml).toContain("12 of 100 pixels differ.")
    expect(xml).toContain('<testsuite name="Accessibility" tests="1" failures="1" skipped="0"')
    expect(xml).toContain("color-contrast (serious)")
  }
)

it("says which new and changed stories are unstable", async () => {
  const outcome = { status: "captured", content: null, accessibility: { status: "off" } } as const
  const change = { status: "changed", image: "new", baseline: "old", comparison: { status: "unavailable" } } as const

  const xml = await report(
    createResult({
      name: "Added",
      outcome: { ...outcome, visual: { status: "new", image: "new", previous: null, unstable: true } }
    }),
    createResult({ name: "Now", outcome: { ...outcome, visual: { ...change, unstable: true } } }),
    createResult({
      name: "Before",
      outcome: { ...outcome, visual: { ...change, unstable: true, unstableInRun: "run-0" } }
    }),
    createResult({ name: "Stable", outcome: { ...outcome, visual: { ...change, unstable: false } } })
  )

  expect(xml).toMatch(/name="Added .*>Unstable: two captures of it disagreed\.<\/failure>/)
  expect(xml).toMatch(/name="Now .*>Unstable: two captures of it disagreed\.<\/failure>/)
  expect(xml).toMatch(/name="Before .*>Unstable: two captures of it disagreed in an earlier run\.<\/failure>/)
  expect(xml).toMatch(/name="Stable .*><\/failure>/)
})

it("passes a story whose issues were all ignored, and still lists them", async () => {
  const xml = await report(
    createResult({
      outcome: {
        status: "captured",
        content: null,
        visual: { status: "unchanged", image: "old", unstable: false },
        accessibility: {
          status: "checked",
          reused: true,
          strict: false,
          violations: [{ ...contrast, isNew: false }]
        }
      }
    })
  )

  expect(xml).not.toContain("<failure")
  expect(xml).toMatch(/<system-out>Ignored issues:.*color-contrast/)
})

it("skips a story that already fails on main, and still says why it fails", async () => {
  const failed = { status: "failed", reason: "play", message: "No button.", image: null, content: null } as const

  const xml = await report(
    createResult({ name: "Old", outcome: { ...failed, isKnown: true } }),
    createResult({ name: "Fresh", outcome: { ...failed, isKnown: false } })
  )

  expect(xml).toContain('<testsuite name="Visual" tests="2" failures="1" skipped="1"')
  expect(xml).toMatch(/name="Old .*<skipped message="The story already fails on main\.">No button\.<\/skipped>/)
  expect(xml).toMatch(/name="Fresh .*<failure message="The story didn't finish\.">No button\.<\/failure>/)
})

it("skips a flaky story that changed or failed", async () => {
  const failed = { status: "failed", reason: "play", message: "No button.", image: null, content: null } as const
  const outcome = capturedOutcome(createResult())

  const visual = {
    status: "changed",
    image: "new",
    baseline: "old",
    comparison: { status: "unavailable" },
    unstable: false
  } as const

  const xml = await report(
    createResult({ name: "Fails", isFlaky: true, outcome: failed }),
    createResult({
      name: "Changes",
      isFlaky: true,
      outcome: { ...outcome, visual }
    }),
    createResult({ name: "Rests", isFlaky: true })
  )

  expect(xml).toContain('<testsuite name="Visual" tests="3" failures="0" skipped="2"')
  expect(xml).toMatch(
    /name="Fails .*<skipped message="The story didn't finish, but it is flaky\.">No button\.<\/skipped>/
  )
  expect(xml).toMatch(/name="Changes .*<skipped message="The image changed, but the story is flaky\."><\/skipped>/)
})

it("skips what wasn't captured, but not the violations that count as new today", async () => {
  const outcome = capturedOutcome(createResult())

  const accessibility = {
    status: "checked",
    reused: true,
    strict: false,
    violations: [{ ...contrast, isNew: true }]
  } as const

  const xml = await report(
    createResult({ unchangedSince: "7de85d5aa0c1" }),
    createResult({
      unchangedSince: "7de85d5aa0c1",
      outcome: { ...outcome, accessibility }
    })
  )

  expect(xml).toContain('<testsuite name="Visual" tests="2" failures="0" skipped="2"')
  expect(xml).toContain("nothing that it loads has changed since commit 7de85d5.")
  expect(xml).toContain('<testsuite name="Accessibility" tests="2" failures="1" skipped="1"')
})

it("escapes markup and drops characters that XML forbids", async () => {
  const xml = await report(
    createResult({
      outcome: { status: "failed", reason: "play", message: '\u001B[31m<button> & "Save"', image: null, content: null }
    })
  )

  expect(xml).toContain("[31m&lt;button&gt; &amp; &quot;Save&quot;</failure>")
})
