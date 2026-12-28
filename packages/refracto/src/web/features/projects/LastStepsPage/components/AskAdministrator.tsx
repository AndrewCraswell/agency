import {
  Body1,
  Button,
  Dialog,
  DialogActions,
  DialogBody,
  DialogContent,
  DialogSurface,
  DialogTitle,
  DialogTrigger,
  type ButtonProps
} from "@fluentui/react-components"
import type { LastSteps } from "../../../../../review/model.ts"
import { CopyButton } from "../../../../shared/components/CopyButton/CopyButton.tsx"
import { askForCheck } from "../LastStepsPage.utils.ts"
import { useAskAdministratorStyles } from "./AskAdministrator.styles.ts"

export interface AskAdministratorProps extends Pick<ButtonProps, "appearance"> {
  steps: LastSteps
  /** What GitHub calls the check. */
  check: string
}

/** For someone who can't change the rules. Refracto sends nothing, so they choose how to ask. */
export function AskAdministrator({ steps, check, appearance }: AskAdministratorProps) {
  const classes = useAskAdministratorStyles()
  const text = askForCheck(check, steps)

  return (
    <Dialog>
      <DialogTrigger disableButtonEnhancement>
        <Button appearance={appearance}>Ask an administrator</Button>
      </DialogTrigger>
      <DialogSurface className={classes.surface}>
        <DialogBody>
          <DialogTitle>Ask an administrator</DialogTitle>
          <DialogContent className={classes.content}>
            Only administrators of {steps.repository} can require a check.
            <Body1 as="p" className={classes.text}>
              {text}
            </Body1>
          </DialogContent>
          <DialogActions>
            <DialogTrigger disableButtonEnhancement>
              <Button>Close</Button>
            </DialogTrigger>
            <CopyButton appearance="primary" label="Copy text" text={text} />
          </DialogActions>
        </DialogBody>
      </DialogSurface>
    </Dialog>
  )
}
