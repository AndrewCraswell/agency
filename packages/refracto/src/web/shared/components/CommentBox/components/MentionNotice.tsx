import { Button, MessageBar, MessageBarActions, MessageBarBody, MessageBarTitle } from "@fluentui/react-components"
import type { Someone } from "../../../../../review/model.ts"
import { firstNameOf } from "../../../names.ts"
import { keepMentioned } from "../../MentionText/MentionText.utils.ts"
import type { CommentDraft } from "../commentDraft.ts"
import { useMentionNoticeStyles } from "./MentionNotice.styles.ts"

export interface MentionNoticeProps {
  draft: CommentDraft
  /** The people who were mentioned and can't open the project yet. */
  guests: readonly Someone[]
  invitedIds: readonly string[]
  onInvite: (id: string) => void
}

/** From this many people, someone may not know how many hear about it. */
const LARGE_GROUP = 25

/** Says who a mention won't reach, or that it reaches many people. */
export function MentionNotice({ draft, guests, invitedIds, onInvite }: MentionNoticeProps) {
  const classes = useMentionNoticeStyles()
  const mentioned = keepMentioned(draft.text, draft.mentions)
  const guest = guests.find(({ id }) => mentioned.some((mention) => mention.id === id))
  const group = mentioned.find(({ memberCount }) => (memberCount ?? 0) > LARGE_GROUP)

  if (guest) {
    const isInvited = invitedIds.includes(guest.id)
    const name = firstNameOf(guest.name)

    return (
      <div className={classes.root}>
        <MessageBar intent={isInvited ? "info" : "warning"} layout="multiline">
          <MessageBarBody>
            <MessageBarTitle>
              {isInvited ? `${name} gets an invite with your comment.` : `${name} can’t open this project yet.`}
            </MessageBarTitle>
            {!isInvited && "Without an invite, this won’t reach them."}
          </MessageBarBody>
          {!isInvited && (
            <MessageBarActions>
              <Button size="small" onClick={() => onInvite(guest.id)}>
                Invite
              </Button>
            </MessageBarActions>
          )}
        </MessageBar>
      </div>
    )
  }

  return (
    group && (
      <div className={classes.root}>
        <MessageBar intent="info" layout="multiline">
          <MessageBarBody>
            <MessageBarTitle>This tells {group.memberCount} people.</MessageBarTitle>
            Mention one person if only one has to answer.
          </MessageBarBody>
        </MessageBar>
      </div>
    )
  )
}
