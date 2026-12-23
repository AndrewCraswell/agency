import { Avatar, Body1, Body1Strong } from "@fluentui/react-components"
import type { Comment } from "../../../../../../../review/model.ts"
import { Quiet } from "../../../../../../shared/components/Quiet/Quiet.tsx"
import { useAge } from "../../../../../../shared/hooks/useAge.ts"
import { useMe } from "../../../../../../shared/hooks/useMe.ts"
import { useChangeCommentsStyles } from "./ChangeComments.styles.ts"

export interface ChangeCommentsProps {
  comments: readonly Comment[]
}

export function ChangeComments({ comments }: ChangeCommentsProps) {
  const classes = useChangeCommentsStyles()
  const ageOf = useAge()
  const { nameOf } = useMe()

  if (comments.length === 0) {
    return null
  }

  return (
    <section className={classes.root}>
      <Body1Strong as="h3" className={classes.heading}>
        Comments
      </Body1Strong>
      {comments.map(({ id, author, createdAt, text }) => (
        <div key={id} className={classes.comment}>
          <Avatar name={author.name} size={28} color="colorful" aria-hidden />
          <div className={classes.words}>
            <span className={classes.author}>
              <Body1Strong>{nameOf(author)}</Body1Strong>
              <Quiet isSmall>{ageOf(createdAt)}</Quiet>
            </span>
            <Body1>{text}</Body1>
          </div>
        </div>
      ))}
    </section>
  )
}
