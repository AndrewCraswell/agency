import {
  Avatar,
  Button,
  Dialog,
  DialogActions,
  DialogBody,
  DialogContent,
  DialogSurface,
  DialogTitle,
  DialogTrigger,
  Field,
  Input
} from "@fluentui/react-components"
import { useNavigate } from "@tanstack/react-router"
import { uniqBy } from "es-toolkit"
import { useState } from "react"
import type { Person, ProjectChoice, TeamSummary } from "../../../../../review/model.ts"
import { isNamed } from "../../../../../review/projects.ts"
import {
  useCreateTeamMutation,
  useGetOrganizationPeopleQuery,
  useGetOrganizationProjectsQuery
} from "../../../../shared/api/reviewApi.ts"
import { useAttempt } from "../../../../shared/hooks/useAttempt.ts"
import { useMe } from "../../../../shared/hooks/useMe.ts"
import { findNameProblem } from "../../findNameProblem.ts"
import { useColleagueSearch } from "../../useColleagueSearch.ts"
import { useNewTeamDialogStyles } from "./NewTeamDialog.styles.ts"
import { PickField } from "./PickField.tsx"

export interface NewTeamDialogProps {
  teams: readonly TeamSummary[]
  onClose: () => void
}

export function NewTeamDialog({ teams, onClose }: NewTeamDialogProps) {
  const classes = useNewTeamDialogStyles()
  const navigate = useNavigate()
  const attempt = useAttempt()
  const { me, nameOf } = useMe()

  const {
    data: organization,
    isError: isOrganizationMissing,
    refetch: loadOrganization
  } = useGetOrganizationPeopleQuery()

  const own = organization?.people.find(({ id, email }) => id === me?.id || (email !== null && email === me?.email))
  const [createTeam, { isLoading }] = useCreateTeamMutation()
  const [name, setName] = useState("")
  /** Until someone changes it, whoever makes the team is in it. */
  const [changedPeople, setPeople] = useState<readonly Person[] | null>(null)
  const [projects, setProjects] = useState<readonly ProjectChoice[]>([])
  const [person, setPerson] = useState("")
  const [project, setProject] = useState("")
  const search = useColleagueSearch(person.trim())
  const { data: allProjects, isError, refetch } = useGetOrganizationProjectsQuery()

  const people = changedPeople ?? (me && own ? [{ ...me, id: own.id }] : [])
  const wanted = name.trim()
  const problem = findNameProblem(name, teams)

  // Before that, the team wouldn't have whoever makes it.
  const isReady = Boolean(wanted && !problem && organization) && !isLoading

  async function handleCreate() {
    if (!isReady) {
      return
    }

    await attempt(async () => {
      const team = { name: wanted, personIds: people.map(({ id }) => id), projectIds: projects.map(({ id }) => id) }
      const { teamId } = await createTeam(team).unwrap()
      await navigate({ to: "/team/$teamId", params: { teamId } })
    })
  }

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogSurface className={classes.surface}>
        <form
          onSubmit={(event) => {
            event.preventDefault()
            void handleCreate()
          }}
        >
          <DialogBody>
            <DialogTitle>New team</DialogTitle>
            <DialogContent className={classes.content}>
              <Field label="Name" validationMessage={problem}>
                <Input value={name} onChange={(_, { value }) => setName(value)} />
              </Field>
              <PickField
                label="People"
                placeholder="Add a person"
                text={person}
                found={organization && search.people}
                chosen={people}
                isError={search.isError || isOrganizationMissing}
                nameOf={nameOf}
                describePicture={describeFace}
                onTextChange={setPerson}
                onChange={(ids) =>
                  setPeople(uniqBy([...people, ...(search.people ?? [])], ({ id }) => id).filter(isIn(ids)))
                }
                onRetry={() => {
                  if (isOrganizationMissing) {
                    void loadOrganization()
                  }

                  if (search.isError) {
                    void search.refetch()
                  }
                }}
              />
              <PickField
                label="Projects"
                placeholder="Add a project"
                text={project}
                found={allProjects?.filter((choice) => isNamed(choice.name, project))}
                chosen={projects}
                isError={isError}
                nameOf={(choice) => choice.name}
                onTextChange={setProject}
                onChange={(ids) => setProjects(allProjects?.filter(isIn(ids)) ?? [])}
                onRetry={refetch}
              />
            </DialogContent>
            <DialogActions>
              <DialogTrigger disableButtonEnhancement>
                <Button>Cancel</Button>
              </DialogTrigger>
              <Button type="submit" appearance="primary" className={classes.create} disabledFocusable={!isReady}>
                Create team
              </Button>
            </DialogActions>
          </DialogBody>
        </form>
      </DialogSurface>
    </Dialog>
  )
}

const describeFace = ({ name }: Person) => <Avatar aria-hidden name={name} color="colorful" />

const isIn =
  (ids: readonly string[]) =>
  ({ id }: { id: string }) =>
    ids.includes(id)
