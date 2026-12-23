import { Dialog, DialogSurface } from "@fluentui/react-components"
import type { ReviewRule } from "../../../../../../review/model.ts"
import type { NewReviewRule } from "../../../../../../review/source.ts"
import { useRuleDialogStyles } from "./RuleDialog.styles.ts"
import { RuleForm } from "./RuleForm.tsx"

export interface RuleDialogProps {
  isOpen: boolean
  /** The one to change. Without it, the dialog makes a new one. */
  rule?: ReviewRule
  onClose: () => void
  onSave: (rule: NewReviewRule) => void
}

export function RuleDialog({ isOpen, rule, onClose, onSave }: RuleDialogProps) {
  const classes = useRuleDialogStyles()

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(_, { open }) => {
        if (!open) {
          onClose()
        }
      }}
    >
      <DialogSurface className={classes.surface}>
        <RuleForm rule={rule} onSave={onSave} />
      </DialogSurface>
    </Dialog>
  )
}
