import { parseAsStringLiteral, useQueryState } from "nuqs"

const SCOPES = ["mine", "all"] as const

export type TeamScope = (typeof SCOPES)[number]

/**
 * Whose teams the page shows. It starts with the person's own ones, and a search looks at all of them. Only another choice
 * than that is in the address.
 */
export function useTeamScope({ isInTeam, isSearching }: { isInTeam: boolean; isSearching: boolean }) {
  const [chosen, setChosen] = useQueryState("teams", parseAsStringLiteral(SCOPES))
  const usual: TeamScope = isInTeam && !isSearching ? "mine" : "all"

  return {
    scope: chosen ?? usual,
    onScopeChange: (scope: TeamScope) => void setChosen(scope === usual ? null : scope)
  }
}
