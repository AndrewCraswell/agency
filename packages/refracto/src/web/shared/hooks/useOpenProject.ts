import { useNavigate } from "@tanstack/react-router"
import type { FoundProject, ProjectSummary } from "../../../review/model.ts"
import { remainingFeatures } from "../../../review/notImplemented.ts"
import { useRecentlyOpened } from "../state/recentlyOpened.ts"
import { useNotify } from "./useNotify.tsx"
import { useProjectKey } from "./useProjectKey.ts"

/** Returns a function that opens a project's runs. Its first team gives it its color in the list of what was opened. */
export function useOpenProject() {
  const navigate = useNavigate()
  const notify = useNotify()
  const add = useRecentlyOpened((store) => store.add)
  const projectKey = useProjectKey()

  return (project: ProjectSummary, teams: FoundProject["teams"] = []) => {
    if (project.isOpen) {
      if (projectKey !== undefined) {
        add(projectKey, { kind: "projects", project, teams, company: null })
      }

      void navigate({ to: "/runs" })
    } else {
      notify({ title: remainingFeatures.otherProjects, intent: "info" })
    }
  }
}
