import {
  Button,
  Dialog,
  DialogActions,
  DialogBody,
  DialogContent,
  DialogSurface,
  DialogTitle,
  DialogTrigger
} from "@fluentui/react-components"
import type { CompanyPerson } from "../../../../../review/model.ts"
import { useChangeCompanyPersonMutation } from "../../../../shared/api/reviewApi.ts"
import { useAttempt } from "../../../../shared/hooks/useAttempt.ts"
import { titleOf } from "./describePerson.ts"
import { usePersonDialogStyles } from "./personDialog.styles.ts"

export interface MakeMemberDialogProps {
  company: string
  person: CompanyPerson
  onClose: () => void
}

export function MakeMemberDialog({ company, person, onClose }: MakeMemberDialogProps) {
  const classes = usePersonDialogStyles()
  const attempt = useAttempt()
  const [changePerson, { isLoading }] = useChangeCompanyPersonMutation()

  async function handleConfirm() {
    if (await attempt(() => changePerson({ id: person.id, isGuest: false }).unwrap())) {
      onClose()
    }
  }

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogSurface className={classes.surface}>
        <DialogBody>
          <DialogTitle>Make {titleOf(person)} a member?</DialogTitle>
          <DialogContent>They’ll see every project that is open to everyone at {company}.</DialogContent>
          <DialogActions>
            <DialogTrigger disableButtonEnhancement>
              <Button>Cancel</Button>
            </DialogTrigger>
            <Button
              appearance="primary"
              className={classes.confirm}
              disabledFocusable={isLoading}
              onClick={() => void handleConfirm()}
            >
              Make member
            </Button>
          </DialogActions>
        </DialogBody>
      </DialogSurface>
    </Dialog>
  )
}
