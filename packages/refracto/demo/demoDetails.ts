import { OWN_PROJECT } from "../src/review/local/describeOwnProject.ts"
import type { ProjectDetails } from "../src/review/model.ts"
import { DEMO_TEAMS, OWN_REPOSITORY, OWN_TEAM } from "./demoProjects.ts"

/** Where the demo's own project is, and who can open it. */
export function createDemoDetails(name: string): ProjectDetails {
  return {
    id: OWN_PROJECT,
    name,
    repository: OWN_REPOSITORY,
    isPrivate: true,
    folder: "packages/design-system",
    company: { name: "Contoso", teams: DEMO_TEAMS.map(({ id, name, isMine }) => ({ id, name, isMine })) },
    teamIds: [OWN_TEAM],
    isOpenToEveryone: false,
    canChange: true
  }
}
