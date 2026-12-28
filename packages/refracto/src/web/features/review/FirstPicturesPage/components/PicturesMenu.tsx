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
import { ImageMultiple20Regular, MoreHorizontal20Regular } from "@fluentui/react-icons"
import { StorybookLogo } from "../../../../shared/components/StorybookLogo/StorybookLogo.tsx"
import { useOpenStory } from "../../../../shared/hooks/useOpenStory.ts"
import { usePageLink, type PageAddress } from "../../../../shared/hooks/usePageLink.ts"

export interface PicturesMenuProps {
  runId: string
  /** Where the review of one picture after the other starts. */
  reviewAddress: PageAddress
}

/** What few people do with the first pictures. */
export function PicturesMenu({ runId, reviewAddress }: PicturesMenuProps) {
  const { storybookProblem, openStorybook } = useOpenStory(runId)
  const reviewLink = usePageLink(reviewAddress)

  return (
    <Menu positioning="below-end">
      <MenuTrigger disableButtonEnhancement>
        <Tooltip content="More for these pictures" relationship="label">
          <Button appearance="subtle" icon={<MoreHorizontal20Regular />} />
        </Tooltip>
      </MenuTrigger>
      <MenuPopover>
        <MenuList>
          <MenuItemLink {...reviewLink} icon={<ImageMultiple20Regular />}>
            Review one by one
          </MenuItemLink>
          <MenuItem
            icon={<StorybookLogo isMuted={storybookProblem !== null} />}
            disabled={storybookProblem !== null}
            subText={storybookProblem ?? undefined}
            onClick={() => openStorybook()}
          >
            Open Storybook
          </MenuItem>
        </MenuList>
      </MenuPopover>
    </Menu>
  )
}
