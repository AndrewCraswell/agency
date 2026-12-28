import {
  Button,
  Dialog,
  DialogActions,
  DialogBody,
  DialogContent,
  DialogSurface,
  DialogTitle,
  DialogTrigger,
  Spinner
} from "@fluentui/react-components"
import { describeError } from "../../../../../shared/api/describeError.ts"
import { useDisconnectMutation } from "../../../../../shared/api/signInApi.ts"
import { ConnectionPicture } from "../../../../../shared/components/ConnectionPicture/ConnectionPicture.tsx"
import { InlineMessage } from "../../../../../shared/components/InlineMessage/InlineMessage.tsx"
import { useNotify } from "../../../../../shared/hooks/useNotify.tsx"
import { useDisconnectDialogStyles } from "./DisconnectDialog.styles.ts"

export interface DisconnectDialogProps {
  host: string
  isOpen: boolean
  onClose: () => void
}

export function DisconnectDialog({ host, isOpen, onClose }: DisconnectDialogProps) {
  const classes = useDisconnectDialogStyles()
  const notify = useNotify()
  const [disconnect, { error, isLoading, reset }] = useDisconnectMutation()

  function handleClose() {
    if (!isLoading) {
      reset()
      onClose()
    }
  }

  async function handleDisconnect() {
    const answer = await disconnect(host)

    if (!answer.error) {
      onClose()
      notify({ title: "GitHub is disconnected" })
    }
  }

  return (
    <Dialog open={isOpen} onOpenChange={handleClose}>
      <DialogSurface className={classes.surface}>
        <div className={classes.picture}>
          <ConnectionPicture />
        </div>
        <DialogBody>
          <DialogTitle>Disconnect GitHub?</DialogTitle>
          <DialogContent className={classes.content}>
            You can still look at every project, but not approve. What you approved stays approved.
            {error && <InlineMessage intent="error">{describeError(error).message}</InlineMessage>}
          </DialogContent>
          <DialogActions>
            <DialogTrigger disableButtonEnhancement>
              <Button disabledFocusable={isLoading}>Cancel</Button>
            </DialogTrigger>
            <Button
              appearance="primary"
              icon={isLoading ? <Spinner size="tiny" aria-hidden /> : undefined}
              disabledFocusable={isLoading}
              onClick={() => void handleDisconnect()}
            >
              {isLoading ? "Disconnecting…" : "Disconnect"}
            </Button>
          </DialogActions>
        </DialogBody>
      </DialogSurface>
    </Dialog>
  )
}
