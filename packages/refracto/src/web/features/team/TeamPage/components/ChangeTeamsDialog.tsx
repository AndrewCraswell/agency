import { useState } from "react"
import type { OrganizationPerson } from "../../../../../review/model.ts"
import { isNamed } from "../../../../../review/projects.ts"
import { useChangeOrganizationPersonMutation, useGetOrganizationTeamsQuery } from "../../../../shared/api/reviewApi.ts"
import { GroupAvatar } from "../../../../shared/components/GroupAvatar/GroupAvatar.tsx"
import { useAttempt } from "../../../../shared/hooks/useAttempt.ts"
import { ChooseDialog } from "../../components/ChooseDialog.tsx"
import { callOf } from "./describePerson.ts"

export interface ChangeTeamsDialogProps {
  person: OrganizationPerson
  onClose: () => void
}

export function ChangeTeamsDialog({ person, onClose }: ChangeTeamsDialogProps) {
  const attempt = useAttempt()
  const [text, setText] = useState("")
  const [changePerson, { isLoading }] = useChangeOrganizationPersonMutation()
  const { data, error, isFetching, refetch } = useGetOrganizationTeamsQuery()

  async function handleChoose(teamIds: readonly string[]) {
    if (await attempt(() => changePerson({ id: person.id, teamIds }).unwrap())) {
      onClose()
    }
  }

  return (
    <ChooseDialog
      title={`Teams of ${callOf(person)}`}
      searchLabel="Find a team"
      action="Save"
      text={text}
      before={person.teams.map(({ id }) => id)}
      nothingLeft="There are no teams yet"
      choices={data?.teams
        .filter(({ name }) => isNamed(name, text))
        .map(({ id, name }) => ({ id, name, note: null, picture: <GroupAvatar size={36} /> }))}
      problem={error ? { subject: "The teams", error, isRetrying: isFetching, onRetry: refetch } : null}
      isSaving={isLoading}
      onTextChange={setText}
      onChoose={(ids) => void handleChoose(ids)}
      onClose={onClose}
    />
  )
}
