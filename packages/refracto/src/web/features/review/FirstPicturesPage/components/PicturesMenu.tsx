import { Button, Menu, MenuItem, MenuList, MenuPopover, MenuTrigger, Tooltip } from "@fluentui/react-components"
import { ImageMultiple20Regular, MoreHorizontal20Regular } from "@fluentui/react-icons"
import { StorybookLogo } from "../../../../shared/components/StorybookLogo/StorybookLogo.tsx"
import { useOpenStory } from "../../../../shared/hooks/useOpenStory.ts"

export interface PicturesMenuProps {
  runId: string
  onReviewEach: () => void
}

/** What few people do with the first pictures. */
export function PicturesMenu({ runId, onReviewEach }: PicturesMenuProps) {
  const { storybookProblem, openStorybook } = useOpenStory(runId)

  return (
    <Menu positioning="below-end">
      <MenuTrigger disableButtonEnhancement>
        <Tooltip content="More for these pictures" relationship="label">
          <Button appearance="subtle" icon={<MoreHorizontal20Regular />} />
        </Tooltip>
      </MenuTrigger>
      <MenuPopover>
        <MenuList>
          <MenuItem icon={<ImageMultiple20Regular />} onClick={onReviewEach}>
            Review one by one
          </MenuItem>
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
