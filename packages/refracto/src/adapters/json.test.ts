import { readFile } from "node:fs/promises"
import { expect, it } from "vite-plus/test"
import { testReporter } from "../contract-tests/reporterContract.ts"
import { createResult, createRun, passedSummary } from "../fixtures/results.ts"
import { createTemporaryFolder } from "../fixtures/temporaryFolder.ts"
import { sliceRun } from "../slicedRun.ts"
import { json } from "./json.ts"

testReporter("json", json(), createTemporaryFolder)

it("puts the summary beside the full results", async () => {
  const run = createRun([createResult()])
  const file = await json().write(sliceRun(run), passedSummary, await createTemporaryFolder())

  expect(JSON.parse(await readFile(file, "utf8"))).toMatchObject({
    summary: { passed: true, total: 1, unchanged: 1 },
    results: [{ key: "button--primary/default" }]
  })
})
