import { Button, MessageBar, MessageBarActions, MessageBarBody, MessageBarTitle } from "@fluentui/react-components"
import { firstNameOf } from "../../../names.ts"
import { keepMentioned } from "../../MentionText/MentionText.utils.ts"
import { findGuests, type CommentDraft } from "../commentDraft.ts"
import { useMentionNoticeStyles } from "./MentionNotice.styles.ts"

export interface MentionNoticeProps {
  draft: CommentDraft
  onInvite: (id: string) => void
}

/** From this many people, someone may not know how many hear about it. */
const LARGE_GROUP = 25

/** Says who a mention won't reach, or that it reaches many people. */
export function MentionNotice({ draft, onInvite }: MentionNoticeProps) {
  const classes = useMentionNoticeStyles()
  const guests = findGuests(draft)
  // Whoever still needs an answer comes before those who already get an invite.
  const guest = guests.find(({ isInvited }) => !isInvited) ?? guests[0]
  const group = keepMentioned(draft.text, draft.mentions).find(({ memberCount }) => (memberCount ?? 0) > LARGE_GROUP)

  if (guest) {
    const { id, email, isInvited } = guest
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
          {!isInvited && email && (
            <MessageBarActions>
              <Button size="small" onClick={() => onInvite(id)}>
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
