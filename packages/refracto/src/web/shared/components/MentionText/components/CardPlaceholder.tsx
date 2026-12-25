import { Body1, Button, Skeleton, SkeletonItem } from "@fluentui/react-components"
import { roundPlaceholder } from "../../../geometry.ts"
import { SkeletonLine } from "../../skeletons/SkeletonLine.tsx"
import { useCardPlaceholderStyles } from "./CardPlaceholder.styles.ts"

export interface CardPlaceholderProps {
  hasFailed: boolean
  onRetry: () => void
}

/** Stands in for a card about someone until it loads. */
export function CardPlaceholder({ hasFailed, onRetry }: CardPlaceholderProps) {
  const classes = useCardPlaceholderStyles()

  return hasFailed ? (
    <div role="alert" className={classes.failed}>
      <Body1>This card didn’t load</Body1>
      <Button size="small" onClick={onRetry}>
        Try again
      </Button>
    </div>
  ) : (
    <Skeleton aria-label="Loading" className={classes.loading}>
      <SkeletonItem {...roundPlaceholder} size={56} />
      <SkeletonLine width="60%" height={16} />
      <SkeletonLine width="80%" />
    </Skeleton>
  )
}
