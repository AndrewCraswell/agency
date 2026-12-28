import { Button, Dropdown, Field, Input, Option } from "@fluentui/react-components"
import { LockClosed48Regular } from "@fluentui/react-icons"
import { useNavigate } from "@tanstack/react-router"
import { useState, type FormEvent, type ReactNode } from "react"
import type { ProjectOrganization, ProjectStorybook } from "../../../../../review/model.ts"
import { describeError } from "../../../../shared/api/describeError.ts"
import { useCreateProjectMutation } from "../../../../shared/api/reviewApi.ts"
import { Placeholder } from "../../../../shared/components/Placeholder/Placeholder.tsx"
import { TeamsField } from "../../../../shared/components/TeamsField/TeamsField.tsx"
import { useAttempt } from "../../../../shared/hooks/useAttempt.ts"
import { usePageLink } from "../../../../shared/hooks/usePageLink.ts"
import { firstTeams } from "../NewProjectPage.utils.ts"
import { AudienceField } from "./AudienceField.tsx"
import { FormActions } from "./FormActions.tsx"
import { useProjectFormStyles } from "./ProjectForm.styles.ts"
import { StorybookChoices } from "./StorybookChoices.tsx"

export interface ProjectFormProps {
  repository: string
  storybooks: readonly ProjectStorybook[]
  /** The folder to start with. Null for the first one without a project. */
  firstChoice: string | null
  organizations: readonly ProjectOrganization[]
  folderDialog: ReactNode
}

/** The status of an answer about a folder that already is a project. */
const TAKEN = 409

export function ProjectForm({ repository, storybooks, firstChoice, organizations, folderDialog }: ProjectFormProps) {
  const classes = useProjectFormStyles()
  const navigate = useNavigate()
  const projectsLink = usePageLink({ to: "/projects" })
  const attempt = useAttempt()
  const [createProject, { isLoading, error, reset }] = useCreateProjectMutation()
  const [folder, setFolder] = useState(firstChoice ?? storybooks.find(({ project }) => !project)?.folder)
  const [typedName, setTypedName] = useState<string | null>(null)
  const [organizationId, setOrganizationId] = useState(organizations[0]?.id ?? "")
  /** Null until someone chooses some. */
  const [chosenTeams, setChosenTeams] = useState<readonly string[] | null>(null)
  const [isOpenToEveryone, setIsOpenToEveryone] = useState(true)
  const chosen = storybooks.find((storybook) => storybook.folder === folder && !storybook.project)
  const organization = organizations.find(({ id }) => id === organizationId)
  const name = typedName ?? chosen?.name ?? ""
  const teamIds = chosenTeams ?? firstTeams(organization?.teams ?? [])
  const teams = (organization?.teams ?? []).filter(({ id }) => teamIds.includes(id))
  const isReady = name.trim() !== "" && (isOpenToEveryone || teams.length > 0)

  if (chosen && error && describeError(error).status === TAKEN) {
    return (
      <Placeholder
        icon={<LockClosed48Regular />}
        title={`${chosen.folder || repository} is already a project`}
        actions={
          <Button appearance="primary" onClick={reset}>
            Choose another Storybook
          </Button>
        }
      >
        It may be one that you can’t open.
      </Placeholder>
    )
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()

    if (!chosen || !organization || !isReady || isLoading) {
      return
    }

    const { data: created, error: problem } = await createProject({
      organizationId: organization.id,
      repository,
      folder: chosen.folder,
      name: name.trim(),
      teamIds: teams.map(({ id }) => id),
      isOpenToEveryone
    })

    if (created) {
      await navigate({ to: "/projects/setup/$projectId", params: { projectId: created.projectId } })
    } else if (describeError(problem).status !== TAKEN) {
      await attempt(() => Promise.reject(problem))
    }
  }

  return (
    <form className={classes.form} onSubmit={handleSubmit}>
      <StorybookChoices
        storybooks={storybooks}
        chosen={chosen?.folder ?? null}
        onChoose={(next) => {
          setFolder(next)
          setTypedName(null)
        }}
      />
      <div className={classes.folder}>{folderDialog}</div>
      {chosen && organization && (
        <>
          {organizations.length > 1 && (
            <Field label="Organization">
              <Dropdown
                value={organization.name}
                selectedOptions={[organization.id]}
                onOptionSelect={(_, { optionValue }) => {
                  if (optionValue) {
                    setOrganizationId(optionValue)
                    setChosenTeams(null)
                    setIsOpenToEveryone(true)
                  }
                }}
              >
                {organizations.map((entry) => (
                  <Option key={entry.id} value={entry.id}>
                    {entry.name}
                  </Option>
                ))}
              </Dropdown>
            </Field>
          )}
          <Field label="Project name">
            <Input value={name} onChange={(_, { value }) => setTypedName(value)} />
          </Field>
          {organization.teams.length > 0 && (
            <>
              <TeamsField teams={organization.teams} chosen={teams} onChange={setChosenTeams} />
              <AudienceField
                organization={organization.name}
                teams={teams}
                isOpenToEveryone={isOpenToEveryone}
                onChange={setIsOpenToEveryone}
              />
            </>
          )}
          <FormActions>
            <Button type="submit" appearance="primary" disabledFocusable={!isReady || isLoading}>
              {isLoading ? "Creating" : "Create project"}
            </Button>
            <Button as="a" {...projectsLink}>
              Cancel
            </Button>
          </FormActions>
        </>
      )}
    </form>
  )
}
