import { Dropdown, Option, type DropdownProps } from "@fluentui/react-components"
import type { OrganizationRole } from "../../../../../review/model.ts"
import { roleNames } from "../../roles.ts"

export interface RoleChoiceProps extends Pick<DropdownProps, "aria-label" | "className"> {
  roles: readonly OrganizationRole[]
  role: OrganizationRole
  onChange: (role: OrganizationRole) => void
}

export function RoleChoice({ roles, role, onChange, ...dropdown }: RoleChoiceProps) {
  return (
    <Dropdown
      {...dropdown}
      value={roleNames[role]}
      selectedOptions={[role]}
      onOptionSelect={(_, { optionValue }) => {
        const next = roles.find((candidate) => candidate === optionValue)

        if (next && next !== role) {
          onChange(next)
        }
      }}
    >
      {roles.map((choice) => (
        <Option key={choice} value={choice}>
          {roleNames[choice]}
        </Option>
      ))}
    </Dropdown>
  )
}
