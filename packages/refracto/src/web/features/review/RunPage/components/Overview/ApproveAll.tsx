import { Button } from "@fluentui/react-components"
import { Checkmark20Regular } from "@fluentui/react-icons"
import { sumBy } from "es-toolkit"
import { plural } from "../../../../../../plural.ts"
import type { RunDetails } from "../../../../../../review/model.ts"
import { ConfirmDialog } from "../../../../../shared/components/ConfirmDialog/ConfirmDialog.tsx"
import type { Review } from "../../../useReview.ts"
import { ComponentPictures } from "../ComponentPictures.tsx"
import { useApproveAllStyles } from "./ApproveAll.styles.ts"

export interface ApproveAllProps {
  unit: RunDetails["unit"]
  review: Review
  onConfirm: () => void
}

/** Approves everything that nothing holds up, after one more look at what that is. */
export function ApproveAll({ unit, review: { ready, open }, onConfirm }: ApproveAllProps) {
  const classes = useApproveAllStyles()
  const count = plural(
    sumBy(ready, ({ size }) => size),
    unit,
    unit === "screenshot" ? "screenshots" : "stories"
  )

  return (
    <ConfirmDialog
      title={`Approve ${count}?`}
      action="Approve all"
      trigger={<Button icon={<Checkmark20Regular />}>Approve all</Button>}
      onConfirm={onConfirm}
    >
      <div className={classes.content}>
        <ComponentPictures changes={ready} width={64} height={52} />
        {open.length > ready.length
          ? "Stories that need attention stay open."
          : "You can still undo this before you submit."}
      </div>
    </ConfirmDialog>
  )
}
