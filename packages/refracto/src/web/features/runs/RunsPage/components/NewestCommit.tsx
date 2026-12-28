import { Avatar, Body1Strong, Skeleton, SkeletonItem } from "@fluentui/react-components"
import type { Branch } from "../../../../../review/model.ts"
import { Quiet } from "../../../../shared/components/Quiet/Quiet.tsx"
import { inSentence } from "../../../../shared/format.ts"
import { useAge } from "../../../../shared/hooks/useAge.ts"
import { useMe } from "../../../../shared/hooks/useMe.ts"
import { useStartRunDialogStyles } from "./StartRunDialog.styles.ts"

export interface NewestCommitProps {
  /** Left out while it loads. */
  branch: Branch | undefined
}

/** What the run takes pictures of. */
export function NewestCommit({ branch }: NewestCommitProps) {
  const classes = useStartRunDialogStyles()
  const ageOf = useAge()
  const { nameOf } = useMe()

  if (!branch) {
    return (
      <Skeleton aria-label="Loading the newest commit" className={classes.commit}>
        <SkeletonItem size={32} className={classes.picture} />
        <span className={classes.words}>
          <SkeletonItem size={16} />
          <SkeletonItem size={12} />
        </span>
      </Skeleton>
    )
  }

  const { title, author, committedAt } = branch

  return (
    <div className={classes.commit}>
      <Avatar name={author?.name} color="colorful" aria-hidden />
      <span className={classes.words}>
        <Body1Strong wrap={false} truncate>
          {title}
        </Body1Strong>
        <Quiet isSmall isTruncated>
          {author ? `${nameOf(author)}, ${inSentence(ageOf(committedAt))}` : ageOf(committedAt)}
        </Quiet>
      </span>
    </div>
  )
}
