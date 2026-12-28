import type { ProjectSummary } from "../../../review/model.ts"
import { otherProjectUrl } from "../projectAddress.ts"
import { usePageLink } from "./usePageLink.ts"
import { useRememberProject } from "./useRememberProject.ts"

/** What an `a` needs to lead to a project's runs, or to the page that sets it up. */
export function useProjectLink(project: ProjectSummary) {
  const remember = useRememberProject()
  const handleClick = () => remember(project)

  const pageLink = usePageLink(
    project.isSettingUp ? { to: "/projects/setup/$projectId", params: { projectId: project.id } } : { to: "/runs" },
    handleClick
  )

  return project.isSettingUp || project.isOpen ? pageLink : { href: otherProjectUrl(project.id), onClick: handleClick }
}
