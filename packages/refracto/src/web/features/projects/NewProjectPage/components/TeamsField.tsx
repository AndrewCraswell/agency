import { Dropdown, Field, Option } from "@fluentui/react-components"
import { PeopleTeam20Regular } from "@fluentui/react-icons"
import type { CompanyTeam } from "../../../../../review/model.ts"
import { useOptionStyles } from "../../../../shared/components/option.styles.ts"

export interface TeamsFieldProps {
  teams: readonly CompanyTeam[]
  chosen: readonly CompanyTeam[]
  onChange: (teamIds: readonly string[]) => void
}

export function TeamsField({ teams, chosen, onChange }: TeamsFieldProps) {
  const classes = useOptionStyles()

  return (
    <Field label="Teams">
      <Dropdown
        multiselect
        placeholder="No team"
        value={chosen.map(({ name }) => name).join(", ")}
        selectedOptions={chosen.map(({ id }) => id)}
        onOptionSelect={(_, { selectedOptions }) => onChange(selectedOptions)}
      >
        {teams.map(({ id, name }) => (
          <Option key={id} value={id} text={name}>
            <span className={classes.option}>
              <PeopleTeam20Regular />
              {name}
            </span>
          </Option>
        ))}
      </Dropdown>
    </Field>
  )
}
