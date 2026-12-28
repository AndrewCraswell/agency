import { Body1, ListItem, mergeClasses } from "@fluentui/react-components"
import { ChevronDown20Regular, ChevronRight20Regular } from "@fluentui/react-icons"
import { useState } from "react"
import type { Conversation, RunDetails } from "../../../../../../review/model.ts"
import { Quiet } from "../../../../../shared/components/Quiet/Quiet.tsx"
import { describeSubject } from "./Comments.utils.ts"
import { ConversationPicture } from "./ConversationPicture.tsx"
import { useConversationRowStyles } from "./ConversationRow.styles.ts"
import { ConversationRow } from "./ConversationRow.tsx"

export interface ConversationBundleProps {
  run: RunDetails
  /** All about the same story. */
  conversations: readonly [Conversation, ...Conversation[]]
  startsOpen: boolean
  onOpen: (conversation: Conversation) => void
}

/** Many conversations about one story, on one line that unfolds. */
export function ConversationBundle({ run, conversations, startsOpen, onOpen }: ConversationBundleProps) {
  const classes = useConversationRowStyles()
  const [choice, setChoice] = useState<boolean | null>(null)
  const isOpen = choice ?? startsOpen
  const { title, subtitle } = describeSubject(run, conversations[0])
  const Chevron = isOpen ? ChevronDown20Regular : ChevronRight20Regular

  return (
    <>
      <ListItem
        tabIndex={0}
        aria-expanded={isOpen}
        className={mergeClasses(classes.row, classes.middle)}
        onAction={() => setChoice(!isOpen)}
      >
        <span className={classes.picture}>
          <ConversationPicture run={run} conversation={conversations[0]} />
        </span>
        <span className={classes.words}>
          <Body1 wrap={false} truncate>
            <span className={classes.title}>{title}</span>
            <span className={classes.subtitle}> {subtitle}</span>
          </Body1>
          <Quiet isSmall>{conversations.length} conversations</Quiet>
        </span>
        <Chevron className={classes.chevron} />
      </ListItem>
      {isOpen &&
        conversations.map((conversation) => (
          <ConversationRow
            key={conversation.id}
            isInside
            run={run}
            conversation={conversation}
            onOpen={() => onOpen(conversation)}
          />
        ))}
    </>
  )
}
