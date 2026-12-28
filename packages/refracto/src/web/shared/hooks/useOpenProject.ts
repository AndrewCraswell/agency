import { useNavigate } from "@tanstack/react-router"
import type { FoundProject, ProjectSummary } from "../../../review/model.ts"
import { useRecentlyOpened } from "../state/recentlyOpened.ts"
import { useProjectKey } from "./useProjectKey.ts"

/** Returns a function that opens a project's runs, or the page that sets it up. Its first team gives it its color in the list of what was opened. */
export function useOpenProject() {
  const navigate = useNavigate()
  const add = useRecentlyOpened((store) => store.add)
  const projectKey = useProjectKey()

  return (project: ProjectSummary, teams: FoundProject["teams"] = []) => {
    if (project.isSettingUp) {
      void navigate({ to: "/projects/setup/$projectId", params: { projectId: project.id } })

      return
    }

    if (projectKey !== undefined) {
      add(projectKey, { kind: "projects", project, teams, organization: null })
    }

    if (project.isOpen) {
      void navigate({ to: "/runs" })
    } else {
      // Loads the app again, so that nothing of this project stays in its memory.
      location.assign(`/projects/${project.id}/runs`)
    }
  }
}
