import { OWN_PROJECT } from "../src/review/local/describeOwnProject.ts"
import type { ProjectDetails } from "../src/review/model.ts"
import { OWN_REPOSITORY } from "./demoProjects.ts"
import { OWN_TEAM } from "./demoTeams.ts"

/** Where the demo's own project is, and who can open it. */
export function createDemoDetails(name: string): ProjectDetails {
  return {
    id: OWN_PROJECT,
    name,
    repository: OWN_REPOSITORY,
    isPrivate: true,
    folder: "packages/design-system",
    organization: { name: "Contoso", teams: [] },
    teamIds: [OWN_TEAM],
    isOpenToEveryone: false,
    canChange: true
  }
}
