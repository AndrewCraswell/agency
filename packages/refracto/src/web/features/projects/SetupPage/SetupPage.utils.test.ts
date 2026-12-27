import { expect, it } from "vite-plus/test"
import { describeWorkflow, isComplete, workflowEditorUrl } from "./SetupPage.utils.ts"
import { joinLines } from "./workflow/writeWorkflow.ts"

const SETUP = {
  id: "booking",
  name: "Booking",
  repository: "contoso/web-ui",
  repositoryUrl: "https://github.com/contoso/web-ui",
  folder: "apps/booking",
  mainBranch: "release/next",
  dashboardUrl: "https://refracto.example",
  workflowFile: null
}

const OWN = { place: "own", cloud: "cloudflare", address: "https://capture.contoso.com" } as const

it("opens a new file on GitHub that is filled in", () => {
  const lines = describeWorkflow(SETUP, OWN)
  const url = new URL(workflowEditorUrl(SETUP, lines))

  expect(url.pathname).toBe("/contoso/web-ui/new/release/next")
  expect(url.searchParams.get("filename")).toBe(".github/workflows/refracto.yml")
  expect(url.searchParams.get("value")).toBe(joinLines(lines))
  expect(joinLines(lines)).toContain("capture-on: https://capture.contoso.com\n")
})

it("opens the file that is there already", () => {
  const setup = { ...SETUP, workflowFile: "jobs:\n  web:\n    uses: x\n" }

  expect(workflowEditorUrl(setup, describeWorkflow(setup, OWN))).toBe(
    "https://github.com/contoso/web-ui/edit/release/next/.github/workflows/refracto.yml"
  )
})

it.each([
  [true, OWN],
  [true, { ...OWN, place: "github", address: "" }],
  [false, { ...OWN, address: "" }],
  [false, { ...OWN, address: "http://capture.contoso.com" }],
  [false, { ...OWN, cloud: "aws" }]
] as const)("is %s that %o is all the workflow needs", (isEnough, choice) => {
  expect(isComplete(choice)).toBe(isEnough)
})
