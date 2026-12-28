import {
  Button,
  Dialog,
  DialogActions,
  DialogBody,
  DialogContent,
  DialogSurface,
  DialogTitle,
  DialogTrigger,
  Field,
  Input
} from "@fluentui/react-components"
import { useState } from "react"
import { readDomain } from "../../../../../../review/organizationDomains.ts"
import { useAddDomainMutation } from "../../../../../shared/api/reviewApi.ts"
import { useAttempt } from "../../../../../shared/hooks/useAttempt.ts"
import { useSettingsDialogStyles } from "../settingsDialog.styles.ts"

export interface AddDomainDialogProps {
  /** The organization's own domains so far. */
  existing: readonly string[]
  onAdd: (name: string) => void
  onClose: () => void
}

export function AddDomainDialog({ existing, onAdd, onClose }: AddDomainDialogProps) {
  const classes = useSettingsDialogStyles()
  const attempt = useAttempt()
  const [addDomain, { isLoading }] = useAddDomainMutation()
  const [text, setText] = useState("")
  const [problem, setProblem] = useState<string | null>(null)

  async function handleNext() {
    const typed = readDomain(text)

    if (typed.domain === null) {
      setProblem(typed.problem)
    } else if (existing.includes(typed.domain)) {
      setProblem(`You already have ${typed.domain}.`)
    } else if (await attempt(() => addDomain(typed.domain).unwrap())) {
      onAdd(typed.domain)
    }
  }

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogSurface className={classes.surface}>
        <form
          noValidate
          onSubmit={(event) => {
            event.preventDefault()
            void handleNext()
          }}
        >
          <DialogBody>
            <DialogTitle>Add a domain</DialogTitle>
            <DialogContent>
              <Field label="Domain" validationMessage={problem} validationState={problem ? "error" : "none"}>
                <Input
                  value={text}
                  placeholder="contoso.com"
                  onChange={(_, { value }) => {
                    setText(value)
                    setProblem(null)
                  }}
                />
              </Field>
            </DialogContent>
            <DialogActions>
              <DialogTrigger disableButtonEnhancement>
                <Button>Cancel</Button>
              </DialogTrigger>
              <Button type="submit" appearance="primary" disabledFocusable={!text.trim() || isLoading}>
                Next
              </Button>
            </DialogActions>
          </DialogBody>
        </form>
      </DialogSurface>
    </Dialog>
  )
}
