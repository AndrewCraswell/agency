import { Avatar, Body1, Body1Strong, Button, Card } from "@fluentui/react-components"
import { Dismiss20Regular, PeopleAdd32Regular, PersonAdd20Regular } from "@fluentui/react-icons"
import { useDisclosure } from "@mantine/hooks"
import type { OrganizationTeamDetails, Person } from "../../../../../review/model.ts"
import { useAddTeamPeopleMutation, useRemoveTeamPersonMutation } from "../../../../shared/api/reviewApi.ts"
import { Hint } from "../../../../shared/components/Hint/Hint.tsx"
import { Placeholder } from "../../../../shared/components/Placeholder/Placeholder.tsx"
import { Quiet } from "../../../../shared/components/Quiet/Quiet.tsx"
import { Section } from "../../../../shared/components/Section/Section.tsx"
import { useAttempt } from "../../../../shared/hooks/useAttempt.ts"
import { useMe } from "../../../../shared/hooks/useMe.ts"
import { useNotify } from "../../../../shared/hooks/useNotify.tsx"
import { roleNames } from "../../roles.ts"
import { AddPeopleDialog } from "./AddPeopleDialog.tsx"
import { useTeamRowsStyles } from "./teamRows.styles.ts"

export interface TeamPeopleProps {
  team: OrganizationTeamDetails
}

export function TeamPeople({ team }: TeamPeopleProps) {
  const { id, name, people, isMine, canChange } = team
  const classes = useTeamRowsStyles()
  const attempt = useAttempt()
  const notify = useNotify()
  const { isMe } = useMe()
  const [isAdding, adding] = useDisclosure()
  const [addPeople] = useAddTeamPeopleMutation()
  const [removePerson, { isLoading }] = useRemoveTeamPersonMutation()

  const me = people.find(({ person }) => isMe(person))?.person

  async function handleRemove(person: Person) {
    if (await attempt(() => removePerson({ id, personId: person.id }).unwrap())) {
      notify({
        title: isMe(person) ? `You left ${name}` : `${person.name} isn’t in ${name} anymore`,
        // Only someone who can add people can take it back.
        onUndo: canChange ? () => void attempt(() => addPeople({ id, personIds: [person.id] }).unwrap()) : undefined
      })
    }
  }

  return (
    <Section
      title="People"
      action={
        canChange && (
          <Button icon={<PersonAdd20Regular />} onClick={adding.open}>
            Add people
          </Button>
        )
      }
    >
      {people.length > 0 ? (
        <Card className={classes.card}>
          <ul className={classes.rows}>
            {people.map(({ person, role }) => (
              <li key={person.id} className={classes.row}>
                <Avatar aria-hidden name={person.name} size={40} color="colorful" />
                <span className={classes.words}>
                  <Body1Strong className={classes.name}>
                    {person.name}
                    {isMe(person) && " (you)"}
                  </Body1Strong>
                  {person.email && <Quiet isTruncated>{person.email}</Quiet>}
                </span>
                <Body1 className={classes.role}>{roleNames[role]}</Body1>
                {canChange && (
                  <Hint label={isMe(person) ? `Leave ${name}` : `Remove ${person.name}`}>
                    <Button
                      appearance="subtle"
                      icon={<Dismiss20Regular />}
                      className={classes.remove}
                      disabledFocusable={isLoading}
                      onClick={() => void handleRemove(person)}
                    />
                  </Hint>
                )}
              </li>
            ))}
          </ul>
        </Card>
      ) : (
        <Placeholder isSmall icon={<PeopleAdd32Regular />} title="Nobody is in this team yet" />
      )}
      {isMine && !canChange && me && (
        <Button className={classes.leave} disabledFocusable={isLoading} onClick={() => void handleRemove(me)}>
          Leave team
        </Button>
      )}
      {isAdding && <AddPeopleDialog team={team} onClose={adding.close} />}
    </Section>
  )
}
