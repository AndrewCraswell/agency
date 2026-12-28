import { useState } from "react"
import type { OrganizationTeamDetails } from "../../../../../review/model.ts"
import { isNamed } from "../../../../../review/projects.ts"
import { useAddTeamProjectsMutation, useGetOrganizationProjectsQuery } from "../../../../shared/api/reviewApi.ts"
import { useAttempt } from "../../../../shared/hooks/useAttempt.ts"
import { teamTint } from "../../../../shared/surfaces.ts"
import { ChooseDialog } from "../../components/ChooseDialog.tsx"
import { describePlace } from "../describePlace.ts"
import { ProjectPicture } from "./ProjectPicture.tsx"

export interface AddProjectsDialogProps {
  team: OrganizationTeamDetails
  onClose: () => void
}

export function AddProjectsDialog({ team, onClose }: AddProjectsDialogProps) {
  const attempt = useAttempt()
  const [text, setText] = useState("")
  const [addProjects, { isLoading }] = useAddTeamProjectsMutation()
  const { data, error, isFetching, refetch } = useGetOrganizationProjectsQuery()

  async function handleChoose(projectIds: readonly string[]) {
    if (await attempt(() => addProjects({ id: team.id, projectIds }).unwrap())) {
      onClose()
    }
  }

  return (
    <ChooseDialog
      title={`Add projects to ${team.name}`}
      searchLabel="Find a project"
      action="Add projects"
      text={text}
      nothingLeft="This team has every project"
      choices={data
        ?.filter(({ id, name, repository }) => {
          const isHere = team.projects.some((project) => project.id === id)

          return !isHere && (isNamed(name, text) || isNamed(repository, text))
        })
        .map((project) => ({
          id: project.id,
          name: project.name,
          note: describePlace(project),
          picture: <ProjectPicture name={project.name} picture={project.picture} tint={teamTint(team.position)} />
        }))}
      problem={error ? { subject: "The projects", error, isRetrying: isFetching, onRetry: refetch } : null}
      isSaving={isLoading}
      onTextChange={setText}
      onChoose={(ids) => void handleChoose(ids)}
      onClose={onClose}
    />
  )
}
