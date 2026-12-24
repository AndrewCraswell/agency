import { Caption1Strong, mergeClasses } from "@fluentui/react-components"
import { Checkmark12Filled, LockClosed12Filled } from "@fluentui/react-icons"
import { uniqBy } from "es-toolkit"
import type { Conversation } from "../../../../review/model.ts"
import { AvatarStack } from "../AvatarStack/AvatarStack.tsx"
import { MarkedAvatar } from "../MarkedAvatar/MarkedAvatar.tsx"
import { usePinStyles } from "./Pin.styles.ts"

export interface PinProps {
  /** One conversation, several in the same place, or none for a comment that someone is still writing. */
  conversations: readonly Conversation[]
  /** Who is writing, while there is no conversation yet. */
  writer?: string
  isOpen?: boolean
  /** The sharp corner is on the right, for a spot close to the edge. */
  isTurned?: boolean
}

/** Marks a spot with its sharp corner, and shows who is talking there and whether it needs someone. */
export function Pin({ conversations, writer, isOpen = false, isTurned = false }: PinProps) {
  const classes = usePinStyles()
  const [first] = conversations
  const isSeveral = conversations.length > 1
  const isResolved = first !== undefined && conversations.every(({ resolved }) => resolved)
  const isBlocking = conversations.some((conversation) => conversation.isBlocking && !conversation.resolved)
  const isLost = !isSeveral && Boolean(first?.isPartMissing)
  const isUnread = conversations.some((conversation) => conversation.isUnread)
  const count = isSeveral ? conversations.length : (first?.messages.length ?? 0)

  return (
    <span
      aria-hidden
      data-custom="pin"
      className={mergeClasses(
        classes.pin,
        isTurned && classes.turned,
        isSeveral && classes.several,
        isResolved && classes.resolved,
        isBlocking && classes.blocking,
        isLost && classes.lost,
        isOpen && classes.open
      )}
    >
      {writer !== undefined && !first && <MarkedAvatar name={writer} />}
      {first && !isSeveral && first.messages[0] && (
        <MarkedAvatar name={first.messages[0].author.name} size={isLost ? 24 : 28} isQuiet={isResolved} />
      )}
      {isSeveral && <AvatarStack people={speakersOf(conversations)} size={24} most={2} />}
      {count > 1 && <Caption1Strong className={classes.count}>{count}</Caption1Strong>}
      {isResolved && (
        <span className={classes.resolvedSign}>
          <Checkmark12Filled />
        </span>
      )}
      {isBlocking && (
        <span className={classes.blockingSign}>
          <LockClosed12Filled />
        </span>
      )}
      {isUnread && !isResolved && !isBlocking && !isOpen && <span className={classes.unreadSign} />}
    </span>
  )
}

function speakersOf(conversations: readonly Conversation[]) {
  return uniqBy(
    conversations.flatMap(({ messages }) => messages.map(({ author }) => author)),
    ({ id }) => id
  )
}
