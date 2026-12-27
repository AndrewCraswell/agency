import { Badge, Body1Strong, Card } from "@fluentui/react-components"
import type { RunDetails } from "../../../../../../review/model.ts"
import { Quiet } from "../../../../../shared/components/Quiet/Quiet.tsx"
import { ComponentPictures } from "../ComponentPictures.tsx"
import { useUnsentReviewStyles } from "./UnsentReview.styles.ts"

export interface UnsentReviewProps {
  run: RunDetails
}

/** The review that waits, so that nobody thinks it is gone. */
export function UnsentReview({ run }: UnsentReviewProps) {
  const classes = useUnsentReviewStyles()

  return (
    <Card appearance="outline" className={classes.card}>
      <ComponentPictures changes={run.changes} width={72} height={52} most={1} />
      <span className={classes.words}>
        <Body1Strong truncate wrap={false} block>
          {run.title}
        </Body1Strong>
        <Quiet isSmall isTruncated>
          {run.branch}
        </Quiet>
      </span>
      <Badge appearance="tint" color="informative" size="large" className={classes.badge}>
        Not sent yet
      </Badge>
    </Card>
  )
}
