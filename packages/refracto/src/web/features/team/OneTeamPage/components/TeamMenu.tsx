import {
  Button,
  Menu,
  MenuDivider,
  MenuItem,
  MenuList,
  MenuPopover,
  MenuTrigger,
  Tooltip
} from "@fluentui/react-components"
import { Delete20Regular, MoreHorizontal20Regular, Rename20Regular } from "@fluentui/react-icons"
import { useDisclosure } from "@mantine/hooks"
import type { OrganizationTeamDetails } from "../../../../../review/model.ts"
import { useGetOrganizationTeamsQuery, useRenameTeamMutation } from "../../../../shared/api/reviewApi.ts"
import { RenameDialog } from "../../../../shared/components/RenameDialog/RenameDialog.tsx"
import { findNameProblem } from "../../findNameProblem.ts"
import { DeleteTeamDialog } from "./DeleteTeamDialog.tsx"

export interface TeamMenuProps {
  team: OrganizationTeamDetails
}

export function TeamMenu({ team }: TeamMenuProps) {
  const [isRenaming, renaming] = useDisclosure()
  const [isDeleting, deleting] = useDisclosure()
  const { data: organization } = useGetOrganizationTeamsQuery()
  const [renameTeam, { isLoading }] = useRenameTeamMutation()

  return (
    <>
      <Menu positioning="below-end">
        <MenuTrigger disableButtonEnhancement>
          <Tooltip content="More" relationship="label">
            <Button appearance="subtle" icon={<MoreHorizontal20Regular />} />
          </Tooltip>
        </MenuTrigger>
        <MenuPopover>
          <MenuList>
            <MenuItem icon={<Rename20Regular />} onClick={renaming.open}>
              Rename
            </MenuItem>
            <MenuDivider />
            <MenuItem icon={<Delete20Regular />} onClick={deleting.open}>
              Delete
            </MenuItem>
          </MenuList>
        </MenuPopover>
      </Menu>
      {isRenaming && (
        <RenameDialog
          title="Rename the team"
          name={team.name}
          isSaving={isLoading}
          findProblem={(name) => findNameProblem(name, organization?.teams.filter(({ id }) => id !== team.id) ?? [])}
          onRename={(name) => renameTeam({ id: team.id, name }).unwrap()}
          onClose={renaming.close}
        />
      )}
      {isDeleting && <DeleteTeamDialog team={team} onClose={deleting.close} />}
    </>
  )
}
