import { expect, it } from "vite-plus/test"
import { joinLines } from "../../../../review/writeWorkflow.ts"
import { describeWorkflow, isComplete, workflowEditorUrl } from "./SetupPage.utils.ts"

const SETUP = {
  id: "booking",
  name: "Booking",
  repository: "contoso/web-ui",
  repositoryUrl: "https://github.com/contoso/web-ui",
  folder: "apps/booking",
  mainBranch: "release/next",
  dashboardUrl: "https://refracto.example",
  workflowFile: null,
  pullRequest: null,
  canPush: true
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

it.each([
  ["https://capture.contoso.com:8443/pictures", '"https://capture.contoso.com:8443/pictures"'],
  [
    "https://capture.contoso.com/\n    secrets: inherit\n  other:",
    '"https://capture.contoso.com/%20%20%20%20secrets:%20inherit%20%20other:"'
  ],
  ["https://capture.contoso.com/ #a", '"https://capture.contoso.com/%20#a"']
])("writes the address %j on one line, also when it comes from someone else’s link", (address, written) => {
  const lines = describeWorkflow(SETUP, { ...OWN, address })

  expect(lines).toHaveLength(describeWorkflow(SETUP, OWN).length)
  expect(joinLines(lines)).toContain(`capture-on: ${written}\n`)
})
