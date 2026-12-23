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
import type { Issue } from "../../../../../../../review/model.ts"
import { useAcceptIssueDialogStyles } from "./AcceptIssueDialog.styles.ts"

export interface AcceptIssueDialogProps {
  issue: Issue
  onAccept: (reason: string) => void
}

const REASONS = ["Fix is planned", "Not a real issue", "Only used in Storybook"]

export function AcceptIssueDialog({ issue, onAccept }: AcceptIssueDialogProps) {
  const classes = useAcceptIssueDialogStyles()
  const [reason, setReason] = useState("")

  return (
    <Dialog>
      <DialogTrigger disableButtonEnhancement>
        <Button size="small" onClick={(event) => event.stopPropagation()}>
          Accept
        </Button>
      </DialogTrigger>
      <DialogSurface className={classes.surface}>
        <DialogBody>
          <DialogTitle>Accept this issue?</DialogTitle>
          <DialogContent className={classes.content}>
            <Body1>{issue.title}. It will stop blocking this story, and your reason is kept with it.</Body1>
            <Field label="Reason" required>
              <Dropdown
                value={reason}
                selectedOptions={[reason]}
                placeholder="Choose a reason"
                onOptionSelect={(_, { optionValue }) => setReason(optionValue ?? "")}
              >
                {REASONS.map((text) => (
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
              <Button appearance="primary" disabledFocusable={!reason} onClick={() => reason && onAccept(reason)}>
                Accept issue
              </Button>
            </DialogTrigger>
          </DialogActions>
        </DialogBody>
      </DialogSurface>
    </Dialog>
  )
}
