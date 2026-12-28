import { Avatar, Body1, Body1Strong, TableCell, TableRow } from "@fluentui/react-components"
import { Mail20Regular } from "@fluentui/react-icons"
import type { CompanyPerson, CompanyRole } from "../../../../../review/model.ts"
import { useChangeCompanyPersonMutation } from "../../../../shared/api/reviewApi.ts"
import { Quiet } from "../../../../shared/components/Quiet/Quiet.tsx"
import { useAttempt } from "../../../../shared/hooks/useAttempt.ts"
import { useNow } from "../../../../shared/hooks/useNow.ts"
import { guestRoles, memberRoles, roleNames } from "../../roles.ts"
import { describePlaces, describeTimeLeft, titleOf } from "./describePerson.ts"
import { usePeopleTableStyles } from "./PeopleTable.styles.ts"
import { PersonMenu } from "./PersonMenu.tsx"
import { RoleChoice } from "./RoleChoice.tsx"

export interface PersonRowProps {
  company: string
  person: CompanyPerson
  isMe: boolean
  canChange: boolean
  /** Tells someone that their change would leave the company without an admin. */
  onLastAdmin: () => void
  isLastAdmin: boolean
}

export function PersonRow({ company, person, isMe, canChange, isLastAdmin, onLastAdmin }: PersonRowProps) {
  const { id, name, email, role, guestOf, expiresAt } = person
  const classes = usePeopleTableStyles()
  const attempt = useAttempt()
  const now = useNow()
  const [changePerson] = useChangeCompanyPersonMutation()
  const title = titleOf(person)
  const note = expiresAt ? describeTimeLeft(expiresAt, now) : email

  function changeRole(next: CompanyRole) {
    if (isLastAdmin) {
      onLastAdmin()
    } else {
      void attempt(() => changePerson({ id, role: next }).unwrap())
    }
  }

  return (
    <TableRow className={classes.row}>
      <TableCell className={classes.person}>
        {name ? (
          <Avatar aria-hidden name={name} size={40} color="colorful" />
        ) : (
          <Avatar aria-hidden icon={<Mail20Regular />} size={40} />
        )}
        <span className={classes.words}>
          <Body1Strong className={classes.name}>
            {title}
            {isMe && " (you)"}
          </Body1Strong>
          {note && note !== title && <Quiet isTruncated>{note}</Quiet>}
        </span>
      </TableCell>
      <TableCell className={classes.teams}>{describePlaces(person)}</TableCell>
      <TableCell className={classes.role}>
        {canChange ? (
          <>
            <RoleChoice
              aria-label={`Role of ${title}`}
              className={classes.roleChoice}
              roles={guestOf ? guestRoles : memberRoles}
              role={role}
              onChange={changeRole}
            />
            <PersonMenu company={company} person={person} isMe={isMe} />
          </>
        ) : (
          <Body1>{roleNames[role]}</Body1>
        )}
      </TableCell>
    </TableRow>
  )
}
