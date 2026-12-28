import {
  Button,
  Menu,
  MenuItem,
  MenuItemLink,
  MenuList,
  MenuPopover,
  MenuTrigger,
  Tooltip
} from "@fluentui/react-components"
import { Link20Regular, MoreHorizontal20Regular, Settings20Regular } from "@fluentui/react-icons"
import { useCopyLink } from "../../hooks/useCopyLink.ts"
import { usePageLink } from "../../hooks/usePageLink.ts"

/** What few people need in the header of a project. */
export function ProjectMenu() {
  const settingsLink = usePageLink({ to: "/settings" })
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
          <MenuItemLink {...settingsLink} icon={<Settings20Regular />}>
            Settings
          </MenuItemLink>
        </MenuList>
      </MenuPopover>
    </Menu>
  )
}
