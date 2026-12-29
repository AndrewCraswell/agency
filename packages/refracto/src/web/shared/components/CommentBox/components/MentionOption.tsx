import { Body1, mergeClasses, Option } from "@fluentui/react-components"
import { GroupAvatar } from "../../GroupAvatar/GroupAvatar.tsx"
import { MarkedAvatar } from "../../MarkedAvatar/MarkedAvatar.tsx"
import { Quiet } from "../../Quiet/Quiet.tsx"
import { splitName, type Candidate } from "../CommentBox.utils.ts"
import { useMentionOptionStyles } from "./MentionOption.styles.ts"

export interface MentionOptionProps {
  id: string
  candidate: Candidate
  /** The letters that someone typed, which stand out in the name. */
  query: string
  isActive: boolean
  onPick: () => void
}

export function MentionOption({ id, candidate, query, isActive, onPick }: MentionOptionProps) {
  const classes = useMentionOptionStyles()
  const { name, note, person } = candidate
  const [before, hit, after] = splitName(name, query)

  return (
    <Option
      id={id}
      value={candidate.id}
      text={name}
      checkIcon={null}
      className={mergeClasses(classes.option, isActive && classes.active)}
      // The caret stays in the box, so that people can go on typing.
      onMouseDown={(event) => event.preventDefault()}
      onClick={onPick}
    >
      <span className={classes.row}>
        {person ? <MarkedAvatar name={name} size={32} isQuiet={!person.canOpenProject} /> : <GroupAvatar />}
        <span className={classes.words}>
          <Body1 truncate wrap={false}>
            {before}
            <span className={classes.hit}>{hit}</span>
            {after}
          </Body1>
          {note && (
            <Quiet isSmall isTruncated>
              {note}
            </Quiet>
          )}
        </span>
      </span>
    </Option>
  )
}
