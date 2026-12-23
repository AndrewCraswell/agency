import { Body1, Button } from "@fluentui/react-components"
import { firstNameOf, joinNames } from "../../../names.ts"
import { AvatarStack } from "../../AvatarStack/AvatarStack.tsx"
import type { Guest } from "../commentDraft.ts"
import { useMentionNoticeStyles } from "./MentionNotice.styles.ts"

export interface GuestNoticeProps {
  /** Everyone in the text who can't open the project yet. */
  guests: readonly Guest[]
  isSending: boolean
  onChange: (guests: readonly Guest[], isInvited: boolean) => void
}

/** Offers to invite the people whom a mention wouldn't reach. */
export function GuestNotice({ guests, isSending, onChange }: GuestNoticeProps) {
  const classes = useMentionNoticeStyles()
  const waiting = guests.filter(({ isInvited }) => !isInvited)
  const isDone = waiting.length === 0
  const shown = isDone ? guests : waiting
  const reachable = shown.filter(({ email }) => email)
  const names = joinNames(shown.map(({ name }) => firstNameOf(name)))
  const getInvites = shown.length === 1 ? "gets an invite" : "get an invite"

  return (
    <div className={classes.row}>
      <AvatarStack people={shown} size={28} isQuiet={!isDone} />
      <Body1 className={classes.words}>
        {names} {isDone ? getInvites : "can’t open this project"}.
      </Body1>
      {reachable.length > 0 && (
        <Button
          size="small"
          appearance={isDone ? "subtle" : "secondary"}
          disabledFocusable={isSending}
          onClick={() => onChange(reachable, !isDone)}
        >
          {isDone ? "Undo" : "Invite"}
        </Button>
      )}
    </div>
  )
}
