import { Button, Skeleton, SkeletonItem } from "@fluentui/react-components"
import { ArrowRight20Regular, CommentDismiss24Regular, ImageSplit20Regular } from "@fluentui/react-icons"
import type { Conversation, Notice } from "../../../../../review/model.ts"
import { useGetConversationsQuery, useGetRunQuery } from "../../../../shared/api/reviewApi.ts"
import { linkToConversation } from "../../../../shared/components/Conversation/Conversation.utils.ts"
import { ConversationPanel } from "../../../../shared/components/Conversation/ConversationPanel.tsx"
import { LoadError } from "../../../../shared/components/LoadError/LoadError.tsx"
import { Placeholder } from "../../../../shared/components/Placeholder/Placeholder.tsx"
import { usePageLink } from "../../../../shared/hooks/usePageLink.ts"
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
  const runId = notice.run.id
  const runLink = usePageLink({ to: "/runs/$runId", params: { runId } })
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
              <OpenConversationButton runId={runId} conversation={conversation} hasPicture={change !== undefined} />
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
            actions={
              <Button as="a" {...runLink}>
                Open the run
              </Button>
            }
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

interface OpenConversationButtonProps {
  runId: string
  conversation: Conversation
  /** It is about a picture, and not about the whole run. */
  hasPicture: boolean
}

function OpenConversationButton({ runId, conversation, hasPicture }: OpenConversationButtonProps) {
  const classes = useConversationNoticeStyles()
  const link = usePageLink(linkToConversation(runId, conversation))

  return (
    <Button
      as="a"
      {...link}
      icon={hasPicture ? <ImageSplit20Regular /> : <ArrowRight20Regular />}
      className={classes.action}
    >
      {hasPicture ? "Compare" : "Open the run"}
    </Button>
  )
}
