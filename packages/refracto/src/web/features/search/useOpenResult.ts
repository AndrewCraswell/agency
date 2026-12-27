import { useNavigate } from "@tanstack/react-router"
import { match } from "ts-pattern"
import type { SearchResult } from "../../../review/model.ts"
import { useOpenProject } from "../../shared/hooks/useOpenProject.ts"

/** Returns a function that opens whatever a search found. */
export function useOpenResult() {
  const navigate = useNavigate()
  const openProject = useOpenProject()

  return (result: SearchResult) => {
    void match(result)
      .with({ kind: "projects" }, ({ project, teams }) => openProject(project, teams))
      .with({ kind: "teams" }, ({ team }) => navigate({ to: "/projects/teams/$teamId", params: { teamId: team.id } }))
      .with({ kind: "pullRequests" }, { kind: "commits" }, ({ run }) =>
        navigate({ to: "/runs/$runId", params: { runId: run.id } })
      )
      .with({ kind: "components" }, ({ component }) =>
        navigate({ to: "/library/$componentId", params: { componentId: component.id } })
      )
      .with({ kind: "stories" }, ({ story: { component, openChange } }) =>
        openChange
          ? navigate({ to: "/runs/$runId/$changeId", params: openChange })
          : navigate({ to: "/library/$componentId", params: { componentId: component.id } })
      )
      .exhaustive()
  }
}
