import { useNavigate } from "@tanstack/react-router"
import type { FoundProject, ProjectSummary } from "../../../review/model.ts"
import { otherProjectUrl } from "../projectAddress.ts"
import { useRememberProject } from "./useRememberProject.ts"

/** Returns a function that opens a project's runs, or the page that sets it up. */
export function useOpenProject() {
  const navigate = useNavigate()
  const remember = useRememberProject()

  return (project: ProjectSummary, teams?: FoundProject["teams"]) => {
    remember(project, teams)

    if (project.isSettingUp) {
      void navigate({ to: "/projects/setup/$projectId", params: { projectId: project.id } })
    } else if (project.isOpen) {
      void navigate({ to: "/runs" })
    } else {
      location.assign(otherProjectUrl(project.id))
    }
  }
}
