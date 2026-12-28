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
import { useRemoveDomainMutation } from "../../../../../shared/api/reviewApi.ts"
import { useAttempt } from "../../../../../shared/hooks/useAttempt.ts"
import { useSettingsDialogStyles } from "../settingsDialog.styles.ts"

export interface RemoveDomainDialogProps {
  organization: string
  name: string
  onClose: () => void
}

export function RemoveDomainDialog({ organization, name, onClose }: RemoveDomainDialogProps) {
  const classes = useSettingsDialogStyles()
  const attempt = useAttempt()
  const [removeDomain, { isLoading }] = useRemoveDomainMutation()

  async function handleRemove() {
    if (await attempt(() => removeDomain(name).unwrap())) {
      onClose()
    }
  }

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogSurface className={classes.surface}>
        <DialogBody>
          <DialogTitle>Remove {name}?</DialogTitle>
          <DialogContent>
            Everyone who is in {organization} stays. New people with an address at {name} need an invitation.
          </DialogContent>
          <DialogActions>
            <DialogTrigger disableButtonEnhancement>
              <Button>Cancel</Button>
            </DialogTrigger>
            <Button
              appearance="primary"
              className={classes.confirm}
              disabledFocusable={isLoading}
              onClick={() => void handleRemove()}
            >
              Remove domain
            </Button>
          </DialogActions>
        </DialogBody>
      </DialogSurface>
    </Dialog>
  )
}
