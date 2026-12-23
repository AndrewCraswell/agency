import { Button, Skeleton, SkeletonItem } from "@fluentui/react-components"
import { ArrowRight20Regular, CommentDismiss24Regular, ImageSplit20Regular } from "@fluentui/react-icons"
import { useNavigate } from "@tanstack/react-router"
import type { Notice } from "../../../../../review/model.ts"
import { useGetConversationsQuery, useGetRunQuery } from "../../../../shared/api/reviewApi.ts"
import { linkToConversation } from "../../../../shared/components/Conversation/Conversation.utils.ts"
import { ConversationPanel } from "../../../../shared/components/Conversation/ConversationPanel.tsx"
import { LoadError } from "../../../../shared/components/LoadError/LoadError.tsx"
import { Placeholder } from "../../../../shared/components/Placeholder/Placeholder.tsx"
import { useConversationNoticeStyles } from "./ConversationNotice.styles.ts"
import { useNoticeDetailsStyles } from "./NoticeDetails.styles.ts"
import { NoticeHeader } from "./NoticeHeader.tsx"
import { RunPictures } from "./RunPictures.tsx"
import { SpotPicture } from "./SpotPicture.tsx"

export interface ConversationNoticeProps {
  notice: Notice
  conversationId: string
  isAlone: boolean
}

/** The picture somebody is talking about as large as it fits, and the conversation beside it. */
export function ConversationNotice({ notice, conversationId, isAlone }: ConversationNoticeProps) {
  const detailsClasses = useNoticeDetailsStyles()
  const classes = useConversationNoticeStyles()
  const navigate = useNavigate()
  const runId = notice.run.id
  const runQuery = useGetRunQuery(runId)
  const talkQuery = useGetConversationsQuery(runId)
  const { data: run } = runQuery
  const conversation = talkQuery.data?.find(({ id }) => id === conversationId)
  const change = run?.changes.find(({ id }) => id === conversation?.place?.changeId)
  const error = (!run && runQuery.error) || (!talkQuery.data && talkQuery.error)
  const isGone = run && talkQuery.data && !conversation

  function handleRetry() {
    void runQuery.refetch()
    void talkQuery.refetch()
  }

  const openRun = () => navigate({ to: "/runs/$runId", params: { runId } })

  return (
    <>
      <section aria-label="Message" className={detailsClasses.main}>
        <NoticeHeader
          notice={notice}
          isAlone={isAlone}
          title={
            <>
              {change ? change.title : notice.about}
              <span className={classes.rest}>
                {change && ` ${change.subtitle}`} in {notice.run.title}
              </span>
            </>
          }
          action={
            conversation && (
              <Button
                icon={change ? <ImageSplit20Regular /> : <ArrowRight20Regular />}
                className={classes.action}
                onClick={() => navigate(linkToConversation(runId, conversation))}
              >
                {change ? "Compare" : "Open the run"}
              </Button>
            )
          }
        />
        {error && (
          <LoadError
            isSmall
            subject="This message"
            error={error}
            isRetrying={runQuery.isFetching || talkQuery.isFetching}
            onRetry={handleRetry}
          />
        )}
        {isGone && (
          <Placeholder
            isSmall
            icon={<CommentDismiss24Regular />}
            title="This conversation was deleted"
            actions={<Button onClick={openRun}>Open the run</Button>}
          />
        )}
        {!error && !isGone && !conversation && (
          <Skeleton aria-label="Loading the message" className={detailsClasses.loading}>
            <SkeletonItem className={detailsClasses.picture} />
          </Skeleton>
        )}
        {run && conversation && change && conversation.place && (
          <SpotPicture change={change} conversation={conversation} place={conversation.place} />
        )}
        {run && conversation && !change && <RunPictures run={run} />}
      </section>
      {run && conversation && (
        <div className={detailsClasses.side}>
          <ConversationPanel run={run} conversation={conversation} change={change} />
        </div>
      )}
    </>
  )
}
