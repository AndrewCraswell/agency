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
  Spinner
} from "@fluentui/react-components"
import { CheckmarkCircle20Filled } from "@fluentui/react-icons"
import type { OrganizationDomain } from "../../../../../../review/model.ts"
import { useGetOrganizationQuery } from "../../../../../shared/api/reviewApi.ts"
import { CopyButton } from "../../../../../shared/components/CopyButton/CopyButton.tsx"
import { useDomainRecordDialogStyles } from "./DomainRecordDialog.styles.ts"
import { RecordFacts } from "./RecordFacts.tsx"

export interface DomainRecordDialogProps {
  domain: OrganizationDomain
  onClose: () => void
}

/** How often the page asks whether the record is there. */
const ASKS_EVERY_MS = 5000

/** What to add to a domain to show that it belongs to the organization. Often, someone else has to do that. */
export function DomainRecordDialog({ domain: { name, state, record }, onClose }: DomainRecordDialogProps) {
  const classes = useDomainRecordDialogStyles()
  useGetOrganizationQuery(undefined, { pollingInterval: state === "waiting" ? ASKS_EVERY_MS : 0 })

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogSurface className={classes.surface}>
        <DialogBody>
          <DialogTitle>{record ? `Add this record to ${name}` : `${name} is verified`}</DialogTitle>
          <DialogContent className={classes.content}>
            {record && <RecordFacts record={record} />}
            {state === "waiting" && (
              <output className={classes.state}>
                <Spinner size="tiny" aria-hidden />
                <Body1>Looking for the record. You can close this.</Body1>
              </output>
            )}
            {!record && (
              <output className={classes.state}>
                <CheckmarkCircle20Filled className={classes.done} />
                <Body1>Anyone with an address at {name} can join now.</Body1>
              </output>
            )}
          </DialogContent>
          <DialogActions>
            <DialogTrigger disableButtonEnhancement>
              <Button appearance={record ? "secondary" : "primary"}>{record ? "Close" : "Done"}</Button>
            </DialogTrigger>
            {record && (
              <CopyButton
                appearance="primary"
                className={classes.copy}
                label="Copy for a colleague"
                text={`Please add this TXT record to ${name}:\n\nName: ${record.name}\nValue: ${record.value}\n`}
              />
            )}
          </DialogActions>
        </DialogBody>
      </DialogSurface>
    </Dialog>
  )
}
