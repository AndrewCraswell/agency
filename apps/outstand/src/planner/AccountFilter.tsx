import { NativeSelect, NativeSelectOption } from "@buildkitgg/shadcn/native-select"
import { useOrganization } from "../context"
import type { Organization } from "../domain/model"

type AccountFilterProps = {
  compact?: boolean
  accounts: Organization["accounts"]
  value: string
  onChange: (value: string) => void
}

export function AccountFilter({ accounts, value, onChange, compact }: AccountFilterProps) {
  const { nameOf } = useOrganization()

  return (
    <NativeSelect
      aria-label="Destination account"
      className={compact ? "w-[162px] text-[13px]" : "max-w-64"}
      value={value}
      onChange={(event) => onChange(event.target.value)}
    >
      <NativeSelectOption value="">All accounts</NativeSelectOption>
      {accounts.map((a) => {
        const workspaceName = nameOf(a.workspaceId)
        const name = workspaceName === a.name ? workspaceName : workspaceName + " / " + a.name

        return (
          <NativeSelectOption value={a.id} key={a.id}>
            {a.platform}
            {(!compact || accounts.some((other) => other.id !== a.id && other.platform === a.platform)) && " / " + name}
          </NativeSelectOption>
        )
      })}
    </NativeSelect>
  )
}
