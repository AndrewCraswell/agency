import type { Notice } from "../../../../../review/model.ts"
import { ConversationNotice } from "./ConversationNotice.tsx"
import { useNoticeDetailsStyles } from "./NoticeDetails.styles.ts"
import { ReviewNotice } from "./ReviewNotice.tsx"

export interface NoticeDetailsProps {
  notice: Notice
  /** The list isn't beside it, so that it needs a way back and is the page's title. */
  isAlone?: boolean
}

/** What a message is about, with everything to answer it right here. */
export function NoticeDetails({ notice, isAlone = false }: NoticeDetailsProps) {
  const classes = useNoticeDetailsStyles()

  return (
    <div className={classes.root}>
      {notice.conversationId ? (
        <ConversationNotice notice={notice} conversationId={notice.conversationId} isAlone={isAlone} />
      ) : (
        <ReviewNotice notice={notice} isAlone={isAlone} />
      )}
    </div>
  )
}
