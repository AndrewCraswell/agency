import type { TeamSummary } from "../../../review/model.ts"

/** Says when another team has a name already. Capital letters make no difference. */
export function findNameProblem(name: string, others: readonly Pick<TeamSummary, "name">[]): string | undefined {
  const isTaken = others.some((team) => team.name.toLowerCase() === name.trim().toLowerCase())

  return isTaken ? `There is already a team called ${name.trim()}.` : undefined
}
