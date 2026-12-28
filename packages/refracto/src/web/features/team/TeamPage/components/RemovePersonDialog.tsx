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
import type { OrganizationPerson } from "../../../../../review/model.ts"
import { useRemoveOrganizationPersonMutation } from "../../../../shared/api/reviewApi.ts"
import { useAttempt } from "../../../../shared/hooks/useAttempt.ts"
import { callOf, titleOf } from "./describePerson.ts"
import { usePersonDialogStyles } from "./personDialog.styles.ts"

export interface RemovePersonDialogProps {
  organization: string
  person: OrganizationPerson
  onClose: () => void
}

export function RemovePersonDialog({ organization, person, onClose }: RemovePersonDialogProps) {
  const classes = usePersonDialogStyles()
  const attempt = useAttempt()
  const [removePerson, { isLoading }] = useRemoveOrganizationPersonMutation()
  const name = callOf(person)
  const places = person.guestOf?.name ?? `${organization}’s projects`

  async function handleConfirm() {
    if (await attempt(() => removePerson(person.id).unwrap())) {
      onClose()
    }
  }

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogSurface className={classes.surface}>
        <DialogBody>
          <DialogTitle>
            {person.guestOf ? `Remove ${titleOf(person)}?` : `Remove ${titleOf(person)} from ${organization}?`}
          </DialogTitle>
          <DialogContent>
            {name} can’t open {places} anymore. What {name} approved stays approved.
          </DialogContent>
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
              Remove
            </Button>
          </DialogActions>
        </DialogBody>
      </DialogSurface>
    </Dialog>
  )
}
