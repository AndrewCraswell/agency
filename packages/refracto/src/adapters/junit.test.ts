import { readFile } from "node:fs/promises"
import { expect, it } from "vitest"
import { testReporter } from "../contract-tests/reporterContract.ts"
import type { StoryResult } from "../contracts/runRecord.ts"
import { contrast, createResult, createRun, passedSummary } from "../fixtures/results.ts"
import { createTemporaryFolder } from "../fixtures/temporaryFolder.ts"
import { junit } from "./junit.ts"

testReporter("junit", junit(), createTemporaryFolder)

async function report(...results: StoryResult[]): Promise<string> {
  const run = createRun(results)

  return readFile(await junit().write(run, passedSummary, await createTemporaryFolder()), "utf8")
}

it("reports a visual change and a new violation as separate failures", async () => {
  const xml = await report(
    createResult({
      outcome: {
        status: "captured",
        visual: {
          status: "changed",
          image: "new",
          baseline: "old",
          comparison: {
            status: "different",
            differentPixels: 12,
            totalPixels: 100,
            sizeChanged: false,
            diffImage: "d"
          },
          unstable: false
        },
        accessibility: {
          status: "checked",
          reused: false,
          strict: false,
          accepted: {},
          violations: [{ ...contrast, isNew: true }]
        }
      }
    })
  )

  expect(xml).toContain('<testsuite name="Visual" tests="1" failures="1" skipped="0"')
  expect(xml).toContain("12 of 100 pixels differ.")
  expect(xml).toContain('<testsuite name="Accessibility" tests="1" failures="1" skipped="0"')
  expect(xml).toContain("color-contrast (serious)")
})

it("passes a story whose violations were all accepted, and still lists them", async () => {
  const xml = await report(
    createResult({
      outcome: {
        status: "captured",
        visual: { status: "unchanged", image: "old", unstable: false },
        accessibility: {
          status: "checked",
          reused: true,
          strict: false,
          accepted: { "color-contrast": 2 },
          violations: [{ ...contrast, isNew: false }]
        }
      }
    })
  )

  expect(xml).not.toContain("<failure")
  expect(xml).toMatch(/<system-out>Accepted violations:.*color-contrast/)
})

it("escapes markup and drops characters that XML forbids", async () => {
  const xml = await report(
    createResult({ outcome: { status: "failed", reason: "play", message: '\u001B[31m<button> & "Save"' } })
  )

  expect(xml).toContain("[31m&lt;button&gt; &amp; &quot;Save&quot;</failure>")
})
