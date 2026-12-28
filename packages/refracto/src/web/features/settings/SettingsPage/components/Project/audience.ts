import type { ProjectDetails } from "../../../../../../review/model.ts"

/** Says who can open a project, as short as a dropdown needs it. */
export function describeAudience({ organization, teamIds, isOpenToEveryone }: ProjectDetails): string {
  if (isOpenToEveryone) {
    return `Everyone at ${organization.name}`
  }

  const names = organization.teams.filter(({ id }) => teamIds.includes(id)).map(({ name }) => name)

  return names.length > 0 ? names.join(", ") : "Only admins"
}
