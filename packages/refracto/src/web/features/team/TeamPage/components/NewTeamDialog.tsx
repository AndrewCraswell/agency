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
  useGetCompanyPeopleQuery,
  useGetCompanyProjectsQuery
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
  const { data: company, isLoading: isLoadingCompany } = useGetCompanyPeopleQuery()
  const own = company?.people.find(({ email }) => email !== null && email === me?.email)
  const [createTeam, { isLoading }] = useCreateTeamMutation()
  const [name, setName] = useState("")
  /** Until someone changes it, whoever makes the team is in it. */
  const [changedPeople, setPeople] = useState<readonly Person[] | null>(null)
  const [projects, setProjects] = useState<readonly ProjectChoice[]>([])
  const [person, setPerson] = useState("")
  const [project, setProject] = useState("")
  const search = useColleagueSearch(person.trim())
  const { data: allProjects, isError, refetch } = useGetCompanyProjectsQuery()

  const people = changedPeople ?? (me && !isLoadingCompany ? [{ ...me, id: own?.id ?? me.id }] : [])
  const wanted = name.trim()
  const problem = findNameProblem(name, teams)

  const handleCreate = () =>
    attempt(async () => {
      const team = { name: wanted, personIds: people.map(({ id }) => id), projectIds: projects.map(({ id }) => id) }
      const { teamId } = await createTeam(team).unwrap()
      await navigate({ to: "/team/$teamId", params: { teamId } })
    })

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
                found={search.people}
                chosen={people}
                isError={search.isError}
                nameOf={nameOf}
                describePicture={describeFace}
                onTextChange={setPerson}
                onChange={(ids) =>
                  setPeople(uniqBy([...people, ...(search.people ?? [])], ({ id }) => id).filter(isIn(ids)))
                }
                onRetry={search.refetch}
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
              <Button
                type="submit"
                appearance="primary"
                className={classes.create}
                disabledFocusable={!wanted || Boolean(problem) || isLoading}
              >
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
