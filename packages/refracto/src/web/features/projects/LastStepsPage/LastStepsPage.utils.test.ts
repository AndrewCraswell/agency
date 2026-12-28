import { describe, expect, it } from "vite-plus/test"
import { CHECK, demoLastSteps, MERGED } from "../../../../../demo/demoLastSteps.ts"
import { askForCheck, blocksNothing, describeCheck, pullRequestUrl } from "./LastStepsPage.utils.ts"

const steps = demoLastSteps("2026-01-05T10:00:00.000Z")
const merged = { ...steps, ...MERGED }

describe("the check", () => {
  it("has the name that Refracto writes until the workflow is merged", () => {
    expect(describeCheck(steps)).toEqual({ name: CHECK, isMerged: false, isRequired: false })
  })

  it("counts once the main branch requires it", () => {
    expect(describeCheck(merged)).toEqual({ name: CHECK, isMerged: true, isRequired: false })
    expect(describeCheck({ ...merged, requiredChecks: ["Test", CHECK] }).isRequired).toBe(true)
  })

  it("isn't merged while only another project of the repository is", () => {
    const other = { ...merged, address: "/projects/forms" }

    // Its folder has the same name as that project's, so the job gets a number.
    expect(describeCheck(other)).toEqual({ name: "design-system-2 / Result", isMerged: false, isRequired: false })
  })
})

it("knows when a change could still be merged without a review", () => {
  expect(blocksNothing(steps)).toBe(true)
  expect(blocksNothing(merged)).toBe(true)
  expect(blocksNothing({ ...merged, requiredChecks: [CHECK] })).toBe(false)
  expect(blocksNothing({ ...steps, approval: null })).toBe(false)
  // Its runs on main come from a workflow of its own, and nobody knows its check.
  expect(blocksNothing({ ...steps, hasRunOnMain: true })).toBe(false)
})

it("finds the pull request by its branch while nobody knows its number", () => {
  expect(pullRequestUrl(steps)).toBe(steps.pullRequest?.url)
  expect(pullRequestUrl({ ...steps, pullRequest: null, branch: "add refracto&more" })).toBe(
    "https://github.com/contoso/web-ui/pulls?q=is%3Apr+head%3Aadd+refracto%26more"
  )
})

it("asks for the check with everything that an administrator needs", () => {
  expect(askForCheck(CHECK, steps)).toContain("“design-system / Result” a required check on main in contoso/web-ui")
})
