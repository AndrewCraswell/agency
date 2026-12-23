import { ToggleButton } from "@fluentui/react-components"
import { Comment20Filled, Comment20Regular } from "@fluentui/react-icons"
import { useGetConversationsQuery } from "../../../../../shared/api/reviewApi.ts"
import { isHoldingUp } from "../../../../../shared/components/Conversation/Conversation.utils.ts"
import { Hint } from "../../../../../shared/components/Hint/Hint.tsx"
import { StatusIcon } from "../../../../../shared/components/StatusIcon/StatusIcon.tsx"
import { useLostFocus } from "../../../../../shared/hooks/useLostFocus.ts"
import { useCommentsPanel } from "../../../useCommentsPanel.ts"
import { useCommentsButtonStyles } from "./CommentsButton.styles.ts"

export interface CommentsButtonProps {
  runId: string
}

/** Opens the comments beside the page, and says how many of them are still open. */
export function CommentsButton({ runId }: CommentsButtonProps) {
  const classes = useCommentsButtonStyles()
  const panel = useCommentsPanel()
  const place = panel.isOpen ? null : "closed"
  const ref = useLostFocus<HTMLButtonElement>(place, place)
  const { data: conversations = [] } = useGetConversationsQuery(runId)
  const open = conversations.filter(({ resolved }) => !resolved)
  const icon = panel.isOpen ? <Comment20Filled /> : <Comment20Regular />

  return (
    <Hint isDescription label="Comments">
      <ToggleButton
        ref={ref}
        appearance="subtle"
        checked={panel.isOpen}
        aria-label={open.length > 0 ? `Comments, ${open.length} open` : "Comments"}
        icon={open.some(isHoldingUp) ? <StatusIcon status="comment" /> : icon}
        className={open.length > 0 ? classes.counted : classes.button}
        onClick={() => (panel.isOpen ? panel.close() : panel.show())}
      >
        {open.length > 0 ? open.length : undefined}
      </ToggleButton>
    </Hint>
  )
}
