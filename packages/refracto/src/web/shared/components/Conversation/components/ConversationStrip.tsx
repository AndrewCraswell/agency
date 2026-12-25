import { Button, MessageBar, MessageBarActions, MessageBarBody } from "@fluentui/react-components"
import { LockClosed20Regular } from "@fluentui/react-icons"
import type { Conversation } from "../../../../../review/model.ts"
import { squareOutline } from "../../../geometry.ts"
import { useMe } from "../../../hooks/useMe.ts"
import { useConversationActions } from "../useConversationActions.ts"
import { useConversationStripStyles } from "./ConversationStrip.styles.ts"
import { OldPictureDialog } from "./OldPictureDialog.tsx"

export interface ConversationStripProps {
  runId: string
  conversation: Conversation
  /** Lets the next click on the picture be its new place. Not given where there is no picture to click. */
  onMove?: () => void
}

/** One line across a conversation for the one thing that matters about it right now, or nothing. */
export function ConversationStrip({ runId, conversation, onMove }: ConversationStripProps) {
  const classes = useConversationStripStyles()
  const { nameOf } = useMe()
  const { reopen } = useConversationActions(runId, conversation)
  const { resolved, isPartMissing, isBlocking, place, oldPicture } = conversation

  if (resolved) {
    return (
      <MessageBar {...squareOutline} intent="success" layout="singleline" className={classes.strip}>
        <MessageBarBody>{nameOf(resolved.by)} resolved this</MessageBarBody>
        <MessageBarActions>
          <Button size="small" onClick={reopen}>
            Reopen
          </Button>
        </MessageBarActions>
      </MessageBar>
    )
  }

  if (isPartMissing) {
    return (
      <MessageBar {...squareOutline} intent="warning" layout="multiline" className={classes.strip}>
        <MessageBarBody>{place?.part ?? "This part"} isn’t in the newest picture.</MessageBarBody>
        <MessageBarActions>
          {place && oldPicture && <OldPictureDialog conversation={conversation} place={place} picture={oldPicture} />}
          {onMove && (
            <Button size="small" onClick={onMove}>
              Move the pin
            </Button>
          )}
        </MessageBarActions>
      </MessageBar>
    )
  }

  return (
    isBlocking && (
      <MessageBar
        {...squareOutline}
        intent="warning"
        layout="singleline"
        icon={<LockClosed20Regular />}
        className={classes.strip}
      >
        <MessageBarBody>Blocks approval until it’s resolved</MessageBarBody>
      </MessageBar>
    )
  )
}
