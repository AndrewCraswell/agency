import { Avatar } from "@fluentui/react-components"
import { useState } from "react"
import type { CompanyTeamDetails } from "../../../../../review/model.ts"
import { useAddTeamPeopleMutation, useFindPeopleQuery } from "../../../../shared/api/reviewApi.ts"
import { useAttempt } from "../../../../shared/hooks/useAttempt.ts"
import { usePeopleSearch } from "../../../../shared/hooks/usePeopleSearch.ts"
import { ChooseDialog } from "../../components/ChooseDialog.tsx"

export interface AddPeopleDialogProps {
  team: CompanyTeamDetails
  onClose: () => void
}

export function AddPeopleDialog({ team, onClose }: AddPeopleDialogProps) {
  const { id, name, people } = team
  const attempt = useAttempt()
  const [text, setText] = useState("")
  const [addPeople, { isLoading }] = useAddTeamPeopleMutation()
  const { found, isFetching, refetch } = usePeopleSearch(text.trim())
  const { error } = useFindPeopleQuery(text.trim())

  async function handleChoose(personIds: readonly string[]) {
    if (await attempt(() => addPeople({ id, personIds }).unwrap())) {
      onClose()
    }
  }

  return (
    <ChooseDialog
      title={`Add people to ${name}`}
      searchLabel="Find a person"
      action="Add people"
      text={text}
      nothingLeft="Type a name to find someone"
      choices={found?.people
        .filter((someone) => !people.some(({ person }) => person.id === someone.id))
        .map((person) => ({
          id: person.id,
          name: person.name,
          note: person.email,
          picture: <Avatar aria-hidden name={person.name} size={36} color="colorful" />
        }))}
      problem={error ? { subject: "The names", error, isRetrying: isFetching, onRetry: refetch } : null}
      isSaving={isLoading}
      onTextChange={setText}
      onChoose={(ids) => void handleChoose(ids)}
      onClose={onClose}
    />
  )
}
