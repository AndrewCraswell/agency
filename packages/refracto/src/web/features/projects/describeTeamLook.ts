import type { TeamProjects } from "../../../review/model.ts"
import { teamTint } from "../../shared/surfaces.ts"

export interface TeamLook {
  label: string
  /** Without a team, each project keeps its own color. */
  tint: string | undefined
}

export function describeTeamLook({ name, position }: Pick<TeamProjects, "name" | "position">): TeamLook {
  return name === null ? { label: "No team", tint: undefined } : { label: name, tint: teamTint(position) }
}
