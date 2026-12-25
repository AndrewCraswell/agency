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
  Dropdown,
  Field,
  Option
} from "@fluentui/react-components"
import { useState } from "react"
import { IGNORE_REASONS } from "../../../../../../../review/ignoreReasons.ts"
import type { Issue } from "../../../../../../../review/model.ts"
import { useIgnoreIssueDialogStyles } from "./IgnoreIssueDialog.styles.ts"

export interface IgnoreIssueDialogProps {
  issue: Issue
  onIgnore: (reason: string) => void
}

export function IgnoreIssueDialog({ issue, onIgnore }: IgnoreIssueDialogProps) {
  const classes = useIgnoreIssueDialogStyles()
  const [reason, setReason] = useState("")

  return (
    <Dialog>
      <DialogTrigger disableButtonEnhancement>
        <Button size="small" onClick={(event) => event.stopPropagation()}>
          Ignore
        </Button>
      </DialogTrigger>
      <DialogSurface className={classes.surface}>
        <DialogBody>
          <DialogTitle>Ignore this issue?</DialogTitle>
          <DialogContent className={classes.content}>
            <Body1>{issue.title}. It will stop blocking this story, and your reason is kept with it.</Body1>
            <Field label="Reason" required>
              <Dropdown
                value={reason}
                selectedOptions={[reason]}
                placeholder="Choose a reason"
                onOptionSelect={(_, { optionValue }) => setReason(optionValue ?? "")}
              >
                {IGNORE_REASONS.map((text) => (
                  <Option key={text}>{text}</Option>
                ))}
              </Dropdown>
            </Field>
          </DialogContent>
          <DialogActions>
            <DialogTrigger disableButtonEnhancement>
              <Button>Cancel</Button>
            </DialogTrigger>
            <DialogTrigger disableButtonEnhancement>
              <Button appearance="primary" disabledFocusable={!reason} onClick={() => reason && onIgnore(reason)}>
                Ignore issue
              </Button>
            </DialogTrigger>
          </DialogActions>
        </DialogBody>
      </DialogSurface>
    </Dialog>
  )
}
