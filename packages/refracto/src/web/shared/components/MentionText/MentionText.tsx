import { mergeClasses } from "@fluentui/react-components"
import type { Mention, RunDetails } from "../../../../review/model.ts"
import { useMe } from "../../hooks/useMe.ts"
import { MentionLink } from "./components/MentionLink.tsx"
import { useMentionTextStyles } from "./MentionText.styles.ts"
import { splitMentions } from "./MentionText.utils.ts"

export interface MentionTextProps {
  text: string
  mentions: readonly Mention[]
  /** With a run, a name opens the card of that person. */
  run?: RunDetails
  /** The people who won't hear about it, whose names look different. */
  unreachedIds?: readonly string[]
}

const NOBODY: readonly string[] = []

/** Words with the names of people in them. */
export function MentionText({ text, mentions, run, unreachedIds = NOBODY }: MentionTextProps) {
  const classes = useMentionTextStyles()
  const { me } = useMe()

  return splitMentions(text, mentions).map(({ text: words, mention }, index) => {
    // The same name can come up twice, so only its place tells the parts apart.
    const key = `${index} ${words}`

    if (!mention) {
      return words
    }

    const className = mergeClasses(
      classes.name,
      run && classes.strong,
      mention.id === me?.id && classes.me,
      unreachedIds.includes(mention.id) && classes.unreached
    )

    return run ? (
      <MentionLink key={key} mention={mention} run={run} className={className}>
        {words}
      </MentionLink>
    ) : (
      <span key={key} data-mention className={className}>
        {words}
      </span>
    )
  })
}
