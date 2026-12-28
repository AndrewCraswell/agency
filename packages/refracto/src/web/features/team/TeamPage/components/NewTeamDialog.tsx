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
import type { Person, ProjectChoice } from "../../../../../review/model.ts"
import { isNamed } from "../../../../../review/projects.ts"
import { useCreateTeamMutation, useGetCompanyProjectsQuery } from "../../../../shared/api/reviewApi.ts"
import { useAttempt } from "../../../../shared/hooks/useAttempt.ts"
import { useMe } from "../../../../shared/hooks/useMe.ts"
import { usePeopleSearch } from "../../../../shared/hooks/usePeopleSearch.ts"
import { useNewTeamDialogStyles } from "./NewTeamDialog.styles.ts"
import { PickField } from "./PickField.tsx"

export interface NewTeamDialogProps {
  /** The names that the company's teams have already. */
  taken: readonly string[]
  onClose: () => void
}

type Chosen = Pick<Person, "id" | "name">

export function NewTeamDialog({ taken, onClose }: NewTeamDialogProps) {
  const classes = useNewTeamDialogStyles()
  const navigate = useNavigate()
  const attempt = useAttempt()
  const { me, nameOf } = useMe()
  const [createTeam, { isLoading }] = useCreateTeamMutation()
  const [name, setName] = useState("")
  /** Until someone changes it, whoever makes the team is in it. */
  const [changedPeople, setPeople] = useState<readonly Chosen[] | null>(null)
  const [projects, setProjects] = useState<readonly ProjectChoice[]>([])
  const [person, setPerson] = useState("")
  const [project, setProject] = useState("")
  const search = usePeopleSearch(person.trim())
  const { data: allProjects, isError, refetch } = useGetCompanyProjectsQuery()

  const people = changedPeople ?? (me ? [me] : [])
  const wanted = name.trim()
  const isTaken = taken.some((other) => other.toLowerCase() === wanted.toLowerCase())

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
              <Field label="Name" validationMessage={isTaken ? `There is already a team called ${wanted}.` : undefined}>
                <Input value={name} onChange={(_, { value }) => setName(value)} />
              </Field>
              <PickField
                label="People"
                placeholder="Add a person"
                text={person}
                found={search.found?.people}
                chosen={people}
                isError={search.isError}
                nameOf={(someone) => nameOf({ ...someone, email: null })}
                describePicture={describeFace}
                onTextChange={setPerson}
                onChange={(ids) =>
                  setPeople(uniqBy([...people, ...(search.found?.people ?? [])], ({ id }) => id).filter(isIn(ids)))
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
                disabledFocusable={!wanted || isTaken || isLoading}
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

const describeFace = ({ name }: Chosen) => <Avatar aria-hidden name={name} color="colorful" />

const isIn =
  (ids: readonly string[]) =>
  ({ id }: { id: string }) =>
    ids.includes(id)
