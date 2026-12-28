import { Button, Menu, MenuItem, MenuList, MenuPopover, MenuTrigger, Tooltip } from "@fluentui/react-components"
import { Link20Regular, MoreHorizontal20Regular, Settings20Regular } from "@fluentui/react-icons"
import { useNavigate } from "@tanstack/react-router"
import type { ReviewAccess } from "../../../../../review/model.ts"
import { ProjectHeader } from "../../../../shared/components/ProjectHeader/ProjectHeader.tsx"
import { useCopyLink } from "../useCopyLink.ts"

export const BACK_TO_RUNS = { to: "/runs", label: "Back to runs" } as const

export interface FirstPicturesHeaderProps {
  name: string
  /** Undefined when nobody can tell. */
  access: ReviewAccess | undefined
}

export function FirstPicturesHeader({ name, access }: FirstPicturesHeaderProps) {
  const navigate = useNavigate()
  const copyLink = useCopyLink()

  return (
    <ProjectHeader
      back={BACK_TO_RUNS}
      name={name}
      need="review"
      repository={access?.repository ?? null}
      folder={access?.folder ?? null}
      actions={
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
      }
    />
  )
}
