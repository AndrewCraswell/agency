import { Avatar, type AvatarSize } from "@fluentui/react-components"
import { useMarkedAvatarStyles } from "./MarkedAvatar.styles.ts"
import { answerMarks, noticeMarks, type AvatarMark } from "./marks.tsx"

export interface MarkedAvatarProps {
  name: string
  size?: AvatarSize
  mark?: AvatarMark
  /** For someone who hasn't answered yet, or whose words are gone. */
  isQuiet?: boolean
}

const LARGE = 32

/** Someone's picture, with a small sign of what they said or why they are here. The text beside it says the same. */
export function MarkedAvatar({ name, size = 28, mark, isQuiet = false }: MarkedAvatarProps) {
  const classes = useMarkedAvatarStyles()
  const isAnswer = mark === "approved" || mark === "rejected" || mark === "blocking"

  return (
    <span data-custom="person" className={classes.root}>
      <Avatar aria-hidden name={name} size={size} color={isQuiet ? "neutral" : "colorful"} />
      {isAnswer && (
        <span className={classes.answer} style={{ color: answerMarks[mark].color }}>
          {size >= LARGE ? answerMarks[mark].large : answerMarks[mark].small}
        </span>
      )}
      {mark && !isAnswer && <span className={classes.notice}>{noticeMarks[mark]}</span>}
    </span>
  )
}
