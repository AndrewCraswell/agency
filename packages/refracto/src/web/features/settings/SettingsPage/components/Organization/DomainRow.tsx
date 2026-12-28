import {
  Badge,
  Button,
  Menu,
  MenuItem,
  MenuList,
  MenuPopover,
  MenuTrigger,
  Tooltip,
  type BadgeProps
} from "@fluentui/react-components"
import { Delete20Regular, MoreHorizontal20Regular } from "@fluentui/react-icons"
import type { OrganizationDomain } from "../../../../../../review/model.ts"
import { useCheckDomainMutation } from "../../../../../shared/api/reviewApi.ts"
import { useAge } from "../../../../../shared/hooks/useAge.ts"
import { useAttempt } from "../../../../../shared/hooks/useAttempt.ts"
import { SettingRow } from "../SettingRow.tsx"
import { useDomainRowStyles } from "./DomainRow.styles.ts"

export interface DomainRowProps {
  domain: OrganizationDomain
  canChange: boolean
  onShowRecord: () => void
  onRemove: () => void
}

const LOOKS: Record<OrganizationDomain["state"], { label: string; color: BadgeProps["color"] }> = {
  verified: { label: "Verified", color: "success" },
  waiting: { label: "Waiting for the record", color: "informative" },
  notFound: { label: "Not found", color: "warning" }
}

export function DomainRow({ domain, canChange, onShowRecord, onRemove }: DomainRowProps) {
  const { name, state, checkedAt, record } = domain
  const classes = useDomainRowStyles()
  const attempt = useAttempt()
  const ageOf = useAge()
  const [checkDomain, { isLoading }] = useCheckDomainMutation()
  const { label, color } = LOOKS[state]

  async function handleCheck() {
    // Every new search is for a new record, so the one from before doesn't help anymore.
    if (await attempt(() => checkDomain(name).unwrap())) {
      onShowRecord()
    }
  }

  return (
    <SettingRow
      title={name}
      badge={
        <Badge appearance="tint" color={color}>
          {label}
        </Badge>
      }
      note={state === "notFound" && checkedAt ? `Checked ${ageOf(checkedAt)}` : undefined}
    >
      {canChange && (
        <span className={classes.actions}>
          {record && (
            <Button aria-label={`Show the record for ${name}`} onClick={onShowRecord}>
              Show record
            </Button>
          )}
          {state === "notFound" && (
            <Button aria-label={`Check ${name} again`} disabledFocusable={isLoading} onClick={handleCheck}>
              Check again
            </Button>
          )}
          <Menu positioning="below-end">
            <MenuTrigger disableButtonEnhancement>
              <Tooltip content={`More for ${name}`} relationship="label">
                <Button appearance="subtle" icon={<MoreHorizontal20Regular />} />
              </Tooltip>
            </MenuTrigger>
            <MenuPopover>
              <MenuList>
                <MenuItem icon={<Delete20Regular />} onClick={onRemove}>
                  Remove
                </MenuItem>
              </MenuList>
            </MenuPopover>
          </Menu>
        </span>
      )}
    </SettingRow>
  )
}
