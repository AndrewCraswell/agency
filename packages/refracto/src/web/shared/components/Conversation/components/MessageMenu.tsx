import { Button, Menu, MenuItem, MenuList, MenuPopover, MenuTrigger, Tooltip } from "@fluentui/react-components"
import { Delete20Regular, Edit20Regular, MoreHorizontal20Regular } from "@fluentui/react-icons"
import { useMessageMenuStyles } from "./MessageMenu.styles.ts"

export interface MessageMenuProps {
  onEdit: () => void
  onDelete: () => void
}

/** What people can do with their own message. */
export function MessageMenu({ onEdit, onDelete }: MessageMenuProps) {
  const classes = useMessageMenuStyles()

  return (
    <Menu positioning="below-end">
      <MenuTrigger disableButtonEnhancement>
        <Tooltip content="More for your comment" relationship="label">
          <Button size="small" appearance="subtle" icon={<MoreHorizontal20Regular />} className={classes.button} />
        </Tooltip>
      </MenuTrigger>
      <MenuPopover>
        <MenuList>
          <MenuItem icon={<Edit20Regular />} onClick={onEdit}>
            Edit
          </MenuItem>
          <MenuItem icon={<Delete20Regular />} onClick={onDelete}>
            Delete
          </MenuItem>
        </MenuList>
      </MenuPopover>
    </Menu>
  )
}
