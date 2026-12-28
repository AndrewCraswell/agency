import type { LastSteps } from "../src/review/model.ts"
import { PULL_REQUEST } from "./demoFirstRun.ts"

const ADDRESS = "/projects/design-system"

/** The workflow once it is on the main branch. */
const WORKFLOW = `name: Refracto

jobs:
  design-system:
    uses: betterapps-hq/refracto-action/.github/workflows/review.yml@v0
    with:
      folder: packages/design-system
      dashboard: https://refracto.example.com${ADDRESS}
`

export const CHECK = "design-system / Result"

/** Right after someone approved the first pictures. */
export function demoLastSteps(approvedAt: string): LastSteps {
  return {
    approval: { by: "Ada Kowalski", isMe: true, at: approvedAt },
    repository: "contoso/web-ui",
    repositoryUrl: "https://github.com/contoso/web-ui",
    folder: "packages/design-system",
    mainBranch: "main",
    branch: "add-refracto",
    pullRequest: PULL_REQUEST,
    merge: null,
    address: ADDRESS,
    workflowFile: null,
    hasRunOnMain: false,
    requiredChecks: [],
    canRequireChecks: true,
    audience: { organization: "Contoso", isOpenToEveryone: true, domain: null }
  }
}

/** Once someone merged that pull request. */
export const MERGED = {
  merge: { by: "Mona Kane", at: "2026-01-06T10:00:00.000Z" },
  workflowFile: WORKFLOW,
  hasRunOnMain: true
} satisfies Partial<LastSteps>
