import { Button } from "@fluentui/react-components"
import { Checkmark20Regular } from "@fluentui/react-icons"
import { uniq } from "es-toolkit"
import { plural } from "../../../../../../plural.ts"
import { sizeOf } from "../../../../../../review/verdicts.ts"
import { ConfirmDialog } from "../../../../../shared/components/ConfirmDialog/ConfirmDialog.tsx"
import type { Review } from "../../../useReview.ts"
import { ComponentPictures } from "../ComponentPictures.tsx"
import { useApproveAllStyles } from "./ApproveAll.styles.ts"

export interface ApproveAllProps {
  review: Review
  onConfirm: () => void
}

/** Approves every screenshot that nothing holds up, after one more look at what they are of. */
export function ApproveAll({ review: { ready, open, readyCount, counts }, onConfirm }: ApproveAllProps) {
  const classes = useApproveAllStyles()

  return (
    <ConfirmDialog
      title={`Approve ${plural(readyCount ?? sizeOf(ready), "screenshot")}?`}
      action="Approve all"
      trigger={<Button icon={<Checkmark20Regular />}>Approve all</Button>}
      onConfirm={onConfirm}
    >
      <div className={classes.content}>
        <ComponentPictures changes={uniq(ready.map(({ change }) => change))} width={64} height={52} />
        {(readyCount === null ? open.length > ready.length : counts.open > readyCount)
          ? "Stories that need attention stay open."
          : "You can still undo this before you submit."}
      </div>
    </ConfirmDialog>
  )
}
