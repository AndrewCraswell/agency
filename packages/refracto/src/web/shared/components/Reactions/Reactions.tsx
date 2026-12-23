import { Button, InteractionTag, InteractionTagPrimary, mergeClasses, Tooltip } from "@fluentui/react-components"
import { useState } from "react"
import type { Reaction } from "../../../../review/model.ts"
import { useMe } from "../../hooks/useMe.ts"
import { nameEmoji } from "../EmojiPicker/emoji.ts"
import { useReactionsStyles } from "./Reactions.styles.ts"
import { nameReactors } from "./Reactions.utils.ts"

export interface ReactionsProps {
  reactions: readonly Reaction[]
  /** Joins in, or takes this person's own reaction back. */
  onToggle: (emoji: string) => void
}

const MOST = 6

/** One chip for each emoji under a message. The chips that this person joined are blue. */
export function Reactions({ reactions, onToggle }: ReactionsProps) {
  const classes = useReactionsStyles()
  const { me, isMe } = useMe()
  const [showsAll, setShowsAll] = useState(false)
  const shown = reactions.length > MOST && !showsAll ? reactions.slice(0, MOST - 1) : reactions
  const hiddenCount = reactions.length - shown.length

  return (
    // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- A `fieldset` is for form fields, and these are buttons.
    <span role="group" aria-label="Reactions" className={classes.root}>
      {shown.map(({ emoji, people }) => {
        const isMine = people.some(isMe)

        return (
          <Tooltip key={emoji} withArrow content={nameReactors(people, me?.id)} relationship="description">
            <InteractionTag size="small" appearance={isMine ? "brand" : "filled"}>
              <InteractionTagPrimary
                aria-label={`${nameEmoji(emoji)}, ${people.length}`}
                aria-pressed={isMine}
                icon={
                  <span aria-hidden className={classes.emoji}>
                    {emoji}
                  </span>
                }
                onClick={() => onToggle(emoji)}
              >
                <span className={mergeClasses(classes.count, isMine && classes.mine)}>{people.length}</span>
              </InteractionTagPrimary>
            </InteractionTag>
          </Tooltip>
        )
      })}
      {hiddenCount > 0 && (
        <Button
          size="small"
          appearance="subtle"
          aria-label={`Show ${hiddenCount} more reactions`}
          className={classes.more}
          onClick={() => setShowsAll(true)}
        >
          +{hiddenCount}
        </Button>
      )}
    </span>
  )
}
