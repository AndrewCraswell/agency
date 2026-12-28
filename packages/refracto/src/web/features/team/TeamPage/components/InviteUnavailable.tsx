import {
  Button,
  DialogActions,
  DialogBody,
  DialogContent,
  DialogSurface,
  DialogTitle,
  DialogTrigger
} from "@fluentui/react-components"
import { useInviteDialogStyles } from "./InviteDialog.styles.ts"

/** Says that nobody can be invited here, before someone fills in the form. */
export function InviteUnavailable() {
  const classes = useInviteDialogStyles()

  return (
    <DialogSurface className={classes.surface}>
      <DialogBody>
        <DialogTitle>Inviting people isn’t available yet</DialogTitle>
        <DialogContent>It needs people to sign in first.</DialogContent>
        <DialogActions>
          <DialogTrigger disableButtonEnhancement>
            <Button appearance="primary">Close</Button>
          </DialogTrigger>
        </DialogActions>
      </DialogBody>
    </DialogSurface>
  )
}
