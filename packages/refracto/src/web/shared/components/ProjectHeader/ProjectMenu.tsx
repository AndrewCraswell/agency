import { Button, Menu, MenuItem, MenuList, MenuPopover, MenuTrigger, Tooltip } from "@fluentui/react-components"
import { Link20Regular, MoreHorizontal20Regular, Settings20Regular } from "@fluentui/react-icons"
import { useNavigate } from "@tanstack/react-router"
import { useCopyLink } from "../../hooks/useCopyLink.ts"

/** What few people need in the header of a project. */
export function ProjectMenu() {
  const navigate = useNavigate()
  const copyLink = useCopyLink()

  return (
    <Menu positioning="below-end">
      <MenuTrigger disableButtonEnhancement>
        <Tooltip content="More for this project" relationship="label">
          <Button appearance="subtle" icon={<MoreHorizontal20Regular />} />
        </Tooltip>
      </MenuTrigger>
      <MenuPopover>
        <MenuList>
          <MenuItem icon={<Link20Regular />} onClick={() => void copyLink()}>
            Copy link to this page
          </MenuItem>
          <MenuItem icon={<Settings20Regular />} onClick={() => void navigate({ to: "/settings" })}>
            Settings
          </MenuItem>
        </MenuList>
      </MenuPopover>
    </Menu>
  )
}
