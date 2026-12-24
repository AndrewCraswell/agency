import { Body1Strong, Button, mergeClasses, Tooltip } from "@fluentui/react-components"
import { truncate } from "es-toolkit/compat"
import type { Conversation } from "../../../../../review/model.ts"
import { Pin } from "../../Pin/Pin.tsx"
import { PIN_SIZE } from "./CommentPins.utils.ts"
import { usePinButtonStyles } from "./PinButton.styles.ts"

export interface PinPosition {
  left: number
  top: number
  isTurned: boolean
}

export interface PinButtonProps {
  conversation: Conversation
  position: PinPosition
  /** Its words are the ones beside the picture. */
  isOpen: boolean
  onClick: () => void
}

const MOST_LETTERS = 90

/** A pin that people can press. Pointing at it shows what was said first. */
export function PinButton({ conversation, position, isOpen, onClick }: PinButtonProps) {
  const { left, top, isTurned } = position
  const classes = usePinButtonStyles()
  const [first] = conversation.messages

  if (!first) {
    return null
  }

  return (
    <Tooltip
      withArrow
      relationship="description"
      visible={isOpen ? false : undefined}
      content={
        <span className={classes.tooltip}>
          <Body1Strong>{first.author.name}</Body1Strong>
          <span className={classes.words}>{truncate(first.text, { length: MOST_LETTERS, omission: "…" })}</span>
        </span>
      }
    >
      <Button
        appearance="transparent"
        aria-label={describePin(conversation)}
        aria-current={isOpen || undefined}
        className={mergeClasses(classes.button, isOpen && classes.open, isTurned && classes.turned)}
        style={{ left, top: top - PIN_SIZE }}
        onClick={onClick}
        onPointerDown={(event) => event.stopPropagation()}
      >
        <Pin conversations={[conversation]} isOpen={isOpen} isTurned={isTurned} />
      </Button>
    </Tooltip>
  )
}

function describePin({ messages, place, resolved, isBlocking, isUnread }: Conversation): string {
  const about = place?.part ? ` on ${place.part}` : ""

  if (resolved) {
    return `Comment from ${messages[0]?.author.name}${about}, resolved`
  }

  return `Comment from ${messages[0]?.author.name}${about}${isBlocking ? ", blocks approval" : ""}${isUnread ? ", unread" : ""}`
}
