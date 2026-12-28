import { Button } from "@fluentui/react-components"
import { Add20Regular } from "@fluentui/react-icons"
import { useState } from "react"
import type { OrganizationDomain } from "../../../../../../review/model.ts"
import { InlineMessage } from "../../../../../shared/components/InlineMessage/InlineMessage.tsx"
import { SettingRow } from "../SettingRow.tsx"
import { SettingRows } from "../SettingRows.tsx"
import { AddDomainDialog } from "./AddDomainDialog.tsx"
import { DomainRecordDialog } from "./DomainRecordDialog.tsx"
import { DomainRow } from "./DomainRow.tsx"
import { RemoveDomainDialog } from "./RemoveDomainDialog.tsx"

export interface OrganizationDomainsProps {
  organization: string
  domains: readonly OrganizationDomain[]
  canChange: boolean
}

type OpenDialog = { kind: "add" } | { kind: "record" | "remove"; name: string }

/** The addresses that let someone join by themselves. */
export function OrganizationDomains({ organization, domains, canChange }: OrganizationDomainsProps) {
  const [dialog, setDialog] = useState<OpenDialog | null>(null)
  const shared = domains.filter(({ isShared }) => isShared)
  const shown = domains.find(({ name }) => dialog?.kind === "record" && name === dialog.name)
  const close = () => setDialog(null)

  return (
    <>
      {shared.map(({ name }) => (
        <InlineMessage key={name} intent="info">
          Another organization here uses {name} too, so new people choose.
        </InlineMessage>
      ))}
      <SettingRows>
        <SettingRow
          title="Email domains"
          note={
            domains.length > 0
              ? "Anyone with one of these addresses can join"
              : "Without one, new people need an invitation"
          }
        >
          {canChange && (
            <Button icon={<Add20Regular />} onClick={() => setDialog({ kind: "add" })}>
              Add domain
            </Button>
          )}
        </SettingRow>
        {domains.map((domain) => (
          <DomainRow
            key={domain.name}
            domain={domain}
            canChange={canChange}
            onShowRecord={() => setDialog({ kind: "record", name: domain.name })}
            onRemove={() => setDialog({ kind: "remove", name: domain.name })}
          />
        ))}
      </SettingRows>
      {dialog?.kind === "add" && (
        <AddDomainDialog
          existing={domains.map(({ name }) => name)}
          onAdd={(name) => setDialog({ kind: "record", name })}
          onClose={close}
        />
      )}
      {shown && <DomainRecordDialog domain={shown} onClose={close} />}
      {dialog?.kind === "remove" && (
        <RemoveDomainDialog organization={organization} name={dialog.name} onClose={close} />
      )}
    </>
  )
}
