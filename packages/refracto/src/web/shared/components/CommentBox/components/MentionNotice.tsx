import { GroupAvatar } from "../../GroupAvatar/GroupAvatar.tsx"
import { keepMentioned } from "../../MentionText/MentionText.utils.ts"
import { Quiet } from "../../Quiet/Quiet.tsx"
import { findGuests, setInvited, type CommentDraft } from "../commentDraft.ts"
import { GuestNotice } from "./GuestNotice.tsx"
import { useMentionNoticeStyles } from "./MentionNotice.styles.ts"

export interface MentionNoticeProps {
  draft: CommentDraft
  /** The comment is on its way, so nothing about it can change. */
  isSending: boolean
  onChange: (draft: CommentDraft) => void
}

/** From this many people, someone may not know how many hear about it. */
const LARGE_GROUP = 25

/** Says who a mention won't reach, or that it reaches many people. */
export function MentionNotice({ draft, isSending, onChange }: MentionNoticeProps) {
  const classes = useMentionNoticeStyles()
  const guests = findGuests(draft)
  const group = keepMentioned(draft.text, draft.mentions).find(({ memberCount }) => (memberCount ?? 0) > LARGE_GROUP)

  return (
    // It stays on the page while it is empty. Otherwise, screen readers wouldn't say what appears in it.
    <div aria-live="polite">
      {guests.length > 0 && (
        <GuestNotice
          guests={guests}
          isSending={isSending}
          onChange={(some, isInvited) => onChange({ ...draft, guests: setInvited(draft.guests, some, isInvited) })}
        />
      )}
      {group && (
        <div className={classes.row}>
          <GroupAvatar size={28} />
          <Quiet>This tells {group.memberCount} people.</Quiet>
        </div>
      )}
    </div>
  )
}
