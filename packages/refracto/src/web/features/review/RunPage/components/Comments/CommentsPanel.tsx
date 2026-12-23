import { Button } from "@fluentui/react-components"
import { DocumentSearch32Regular } from "@fluentui/react-icons"
import { useNavigate } from "@tanstack/react-router"
import type { Conversation, RunDetails } from "../../../../../../review/model.ts"
import { useGetConversationsQuery } from "../../../../../shared/api/reviewApi.ts"
import { linkToConversation } from "../../../../../shared/components/Conversation/Conversation.utils.ts"
import { ConversationPanel } from "../../../../../shared/components/Conversation/ConversationPanel.tsx"
import { LoadError } from "../../../../../shared/components/LoadError/LoadError.tsx"
import { Placeholder } from "../../../../../shared/components/Placeholder/Placeholder.tsx"
import { SidePanel } from "../../../../../shared/components/SidePanel/SidePanel.tsx"
import { useLostFocus } from "../../../../../shared/hooks/useLostFocus.ts"
import { useCommentsPanel } from "../../../useCommentsPanel.ts"
import { findChange } from "./Comments.utils.ts"
import { CloseComments, CommentsHeading } from "./CommentsHeading.tsx"
import { useCommentsPanelStyles } from "./CommentsPanel.styles.ts"
import { CommentsSkeleton } from "./CommentsSkeleton.tsx"
import { ConversationList } from "./ConversationList.tsx"
import { RunCommentBox } from "./RunCommentBox.tsx"

export interface CommentsPanelProps {
  run: RunDetails
  /** What is on screen beside it. */
  changeId?: string
  shotId?: string
  /** Lets the next click on the picture be the new place of a conversation. */
  onMove?: (conversation: Conversation) => void
}

/** Every conversation about a run, or one of them, beside whatever people are looking at. */
export function CommentsPanel({ run, changeId, shotId, onMove }: CommentsPanelProps) {
  const classes = useCommentsPanelStyles()
  const navigate = useNavigate()
  const panel = useCommentsPanel()
  const ref = useLostFocus<HTMLElement>(panel.openId ?? "all", "all")
  const { data: conversations, error, isFetching, refetch } = useGetConversationsQuery(run.id)
  const open = conversations?.find(({ id }) => id === panel.openId)

  /** Goes to the picture that a conversation is about, unless it is on screen already. */
  function handleOpen(conversation: Conversation) {
    const { id, place } = conversation

    if (place && (place.changeId !== changeId || place.shotId !== shotId)) {
      void navigate(linkToConversation(run.id, conversation, true))
    } else {
      panel.show(id)
    }
  }

  if (open) {
    return (
      <ConversationPanel
        ref={ref}
        key={open.id}
        run={run}
        conversation={open}
        change={findChange(run, open)}
        end={<CloseComments />}
        onBack={() => panel.show()}
        onMove={onMove && open.place?.shotId === shotId ? () => onMove(open) : undefined}
      />
    )
  }

  if (conversations && panel.openId) {
    return (
      <SidePanel ref={ref} label="Comments">
        <div className={classes.goneHeading}>
          <CloseComments />
        </div>
        <div className={classes.center}>
          <Placeholder
            isSmall
            icon={<DocumentSearch32Regular />}
            title="This comment is gone"
            actions={<Button onClick={() => panel.show()}>See all comments</Button>}
          >
            It may have been deleted.
          </Placeholder>
        </div>
      </SidePanel>
    )
  }

  if (!conversations && !error) {
    return <CommentsSkeleton />
  }

  return (
    <SidePanel ref={ref} label="Comments">
      <CommentsHeading />
      {!conversations && error && (
        <div className={classes.center}>
          <LoadError isSmall subject="Comments" error={error} isRetrying={isFetching} onRetry={refetch} />
        </div>
      )}
      {conversations && (
        <>
          <ConversationList run={run} conversations={conversations} changeId={changeId} onOpen={handleOpen} />
          <RunCommentBox run={run} onSent={panel.show} />
        </>
      )}
    </SidePanel>
  )
}
