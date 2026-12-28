import { Body1, Body1Strong } from "@fluentui/react-components"
import type { OrganizationPerson } from "../../../../../../review/model.ts"
import { Quiet } from "../../../../../shared/components/Quiet/Quiet.tsx"
import { afterVerb, formatAge } from "../../../../../shared/format.ts"
import { useNow } from "../../../../../shared/hooks/useNow.ts"
import { roleNames } from "../../../../team/roles.ts"
import { describeTimeLeft, titleOf } from "../../../../team/TeamPage/components/describePerson.ts"
import { PersonMenu } from "../../../../team/TeamPage/components/PersonMenu.tsx"
import { PersonPicture } from "../../../../team/TeamPage/components/PersonPicture.tsx"
import { useGuestsStyles } from "./Guests.styles.ts"

export interface GuestRowProps {
  organization: string
  guest: OrganizationPerson
  canChange: boolean
}

export function GuestRow({ organization, guest, canChange }: GuestRowProps) {
  const classes = useGuestsStyles()
  const now = useNow()
  const { name, role, joinedAt, expiresAt } = guest

  return (
    <li className={classes.row}>
      <PersonPicture name={name} />
      <span className={classes.words}>
        <Body1Strong className={classes.name}>{titleOf(guest)}</Body1Strong>
        {expiresAt && <Quiet>{describeTimeLeft(expiresAt, now)}</Quiet>}
        {joinedAt && <Quiet>Joined {afterVerb(formatAge(joinedAt, now))}</Quiet>}
      </span>
      <Body1>{roleNames[role]}</Body1>
      {canChange && <PersonMenu organization={organization} person={guest} isMe={false} />}
    </li>
  )
}
