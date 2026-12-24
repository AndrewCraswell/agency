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
import { MoreHorizontal20Regular, Pulse20Regular } from "@fluentui/react-icons"
import { useOpenStory, type StoryLocation } from "../../hooks/useOpenStory.ts"
import { StorybookLogo } from "../StorybookLogo/StorybookLogo.tsx"
import { VsCodeLogo } from "../VsCodeLogo/VsCodeLogo.tsx"
import { useStoryMenuStyles } from "./StoryMenu.styles.ts"

export interface StoryMenuProps {
  story: StoryLocation
  /** The run the story is shown in, or nothing on pages that show the main branch. */
  runId?: string
  /** The story's name, for people who can't see where the menu is. */
  name?: string
  /** Show the keys that do the same thing, on pages where they work. */
  hasShortcuts?: boolean
  isFlaky?: boolean
  onToggleFlaky?: () => void
}

/** Less common things to do with a story, one click away. It is the same menu everywhere a story appears. */
export function StoryMenu(props: StoryMenuProps) {
  const { story, runId, name = "this story", hasShortcuts = false, isFlaky = false, onToggleFlaky } = props
  const classes = useStoryMenuStyles()
  const { storybookProblem, openStorybook, openEditor } = useOpenStory(runId)
  const keyFor = (key: string) => (hasShortcuts ? key : undefined)

  return (
    <Menu positioning="below-end">
      <MenuTrigger disableButtonEnhancement>
        <Tooltip content={`More for ${name}`} relationship="label">
          <Button
            appearance="subtle"
            icon={<MoreHorizontal20Regular />}
            className={classes.trigger}
            onClick={(event) => event.stopPropagation()}
          />
        </Tooltip>
      </MenuTrigger>
      <MenuPopover>
        <MenuList>
          <MenuItem
            icon={<StorybookLogo isMuted={storybookProblem !== null} />}
            secondaryContent={keyFor("S")}
            disabled={storybookProblem !== null}
            subText={storybookProblem ?? undefined}
            onClick={() => openStorybook(story.storyId)}
          >
            Open in Storybook
          </MenuItem>
          <MenuItem icon={<VsCodeLogo />} secondaryContent={keyFor("V")} onClick={() => openEditor(story.file)}>
            Open in VS Code
          </MenuItem>
          {onToggleFlaky && <MenuDivider />}
          {onToggleFlaky && (
            <MenuItem icon={<Pulse20Regular />} secondaryContent={keyFor("F")} onClick={onToggleFlaky}>
              {isFlaky ? "Not flaky" : "Mark as flaky"}
            </MenuItem>
          )}
        </MenuList>
      </MenuPopover>
    </Menu>
  )
}
