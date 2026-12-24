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
import {
  Checkmark20Regular,
  Link20Regular,
  LockClosed20Regular,
  LockOpen20Regular,
  MoreHorizontal20Regular
} from "@fluentui/react-icons"
import type { Conversation } from "../../../../../review/model.ts"
import { useConversationActions } from "../useConversationActions.ts"
import { useConversationActionsStyles } from "./ConversationActions.styles.ts"

export interface ConversationActionsProps {
  runId: string
  conversation: Conversation
}

/** Resolve, and the rarer things in one menu. */
export function ConversationActions({ runId, conversation }: ConversationActionsProps) {
  const classes = useConversationActionsStyles()
  const { resolve, setBlocking, copyLink } = useConversationActions(runId, conversation)
  const { isBlocking, resolved } = conversation

  return (
    <span className={classes.root}>
      {!resolved && (
        <Button size="small" appearance="subtle" icon={<Checkmark20Regular />} onClick={() => void resolve()}>
          Resolve
        </Button>
      )}
      <Menu positioning="below-end">
        <MenuTrigger disableButtonEnhancement>
          <Tooltip content="More for this conversation" relationship="label">
            <Button size="small" appearance="subtle" icon={<MoreHorizontal20Regular />} />
          </Tooltip>
        </MenuTrigger>
        <MenuPopover>
          <MenuList>
            <MenuItem icon={<Link20Regular />} onClick={copyLink}>
              Copy link
            </MenuItem>
            {!resolved && (
              <>
                <MenuDivider />
                <MenuItem
                  icon={isBlocking ? <LockOpen20Regular /> : <LockClosed20Regular />}
                  onClick={() => setBlocking(!isBlocking)}
                >
                  {isBlocking ? "Stop blocking approval" : "Block approval"}
                </MenuItem>
              </>
            )}
          </MenuList>
        </MenuPopover>
      </Menu>
    </span>
  )
}
