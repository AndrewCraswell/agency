import type { FoundProject, ProjectSummary } from "../../../review/model.ts"
import { useRecentlyOpened } from "../state/recentlyOpened.ts"
import { useProjectKey } from "./useProjectKey.ts"

/**
 * Returns a function that puts a project on the list of what was opened, unless someone still sets it up. Its first team
 * gives it its color there.
 */
export function useRememberProject() {
  const add = useRecentlyOpened((store) => store.add)
  const projectKey = useProjectKey()

  return (project: ProjectSummary, teams: FoundProject["teams"] = []) => {
    if (projectKey !== undefined && !project.isSettingUp) {
      add(projectKey, { kind: "projects", project, teams, organization: null })
    }
  }
}
