import {
  Button,
  Menu,
  MenuDivider,
  MenuItem,
  MenuItemLink,
  MenuList,
  MenuPopover,
  MenuTrigger,
  Tooltip
} from "@fluentui/react-components"
import {
  Delete20Regular,
  Mail20Regular,
  MailArrowForward20Regular,
  MoreHorizontal20Regular,
  PeopleTeam20Regular,
  PersonAdd20Regular
} from "@fluentui/react-icons"
import { useDisclosure } from "@mantine/hooks"
import type { OrganizationPerson } from "../../../../../review/model.ts"
import {
  useRemoveOrganizationPersonMutation,
  useSendInvitationAgainMutation
} from "../../../../shared/api/reviewApi.ts"
import { useAttempt } from "../../../../shared/hooks/useAttempt.ts"
import { useNotify } from "../../../../shared/hooks/useNotify.tsx"
import { ChangeTeamsDialog } from "./ChangeTeamsDialog.tsx"
import { titleOf } from "./describePerson.ts"
import { MakeMemberDialog } from "./MakeMemberDialog.tsx"
import { RemovePersonDialog } from "./RemovePersonDialog.tsx"

export interface PersonMenuProps {
  organization: string
  person: OrganizationPerson
  isMe: boolean
}

export function PersonMenu({ organization, person, isMe }: PersonMenuProps) {
  const { id, email, guestOf, expiresAt } = person
  const attempt = useAttempt()
  const notify = useNotify()
  const [isChangingTeams, changingTeams] = useDisclosure()
  const [isMakingMember, makingMember] = useDisclosure()
  const [isRemoving, removing] = useDisclosure()
  const [sendAgain] = useSendInvitationAgainMutation()
  const [removePerson] = useRemoveOrganizationPersonMutation()
  const isInvited = expiresAt !== null
  const title = titleOf(person)

  async function handleSendAgain() {
    if (await attempt(() => sendAgain(id).unwrap())) {
      notify({ title: "Invitation sent again", body: title })
    }
  }

  async function handleTakeBack() {
    if (await attempt(() => removePerson(id).unwrap())) {
      notify({ title: "Invitation taken back", body: title })
    }
  }

  return (
    <>
      <Menu positioning="below-end">
        <MenuTrigger disableButtonEnhancement>
          <Tooltip content={`More for ${title}`} relationship="label">
            <Button appearance="subtle" icon={<MoreHorizontal20Regular />} />
          </Tooltip>
        </MenuTrigger>
        <MenuPopover>
          <MenuList>
            {!guestOf && (
              <MenuItem icon={<PeopleTeam20Regular />} onClick={changingTeams.open}>
                Change teams
              </MenuItem>
            )}
            {guestOf && !isInvited && (
              <MenuItem icon={<PersonAdd20Regular />} onClick={makingMember.open}>
                Make member
              </MenuItem>
            )}
            {isInvited && (
              <MenuItem icon={<MailArrowForward20Regular />} onClick={() => void handleSendAgain()}>
                Send again
              </MenuItem>
            )}
            {!isInvited && !isMe && email && (
              <MenuItemLink icon={<Mail20Regular />} href={`mailto:${email}`}>
                Send an email
              </MenuItemLink>
            )}
            {!isMe && <MenuDivider />}
            {!isMe && (
              <MenuItem icon={<Delete20Regular />} onClick={isInvited ? () => void handleTakeBack() : removing.open}>
                {isInvited ? "Take back invitation" : `Remove from ${guestOf?.name ?? organization}`}
              </MenuItem>
            )}
          </MenuList>
        </MenuPopover>
      </Menu>
      {isChangingTeams && <ChangeTeamsDialog person={person} onClose={changingTeams.close} />}
      {isMakingMember && <MakeMemberDialog organization={organization} person={person} onClose={makingMember.close} />}
      {isRemoving && <RemovePersonDialog organization={organization} person={person} onClose={removing.close} />}
    </>
  )
}
