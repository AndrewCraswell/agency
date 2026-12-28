import { Dropdown, Field, Option } from "@fluentui/react-components"
import { Building20Regular, PeopleTeam20Regular } from "@fluentui/react-icons"
import type { OrganizationTeam } from "../../../../../review/model.ts"
import { useOptionStyles } from "../../../../shared/components/option.styles.ts"
import { describeTeamsOnly } from "../NewProjectPage.utils.ts"

export interface AudienceFieldProps {
  organization: string
  /** The teams that someone chose for the project. */
  teams: readonly OrganizationTeam[]
  isOpenToEveryone: boolean
  onChange: (isOpenToEveryone: boolean) => void
}

const EVERYONE = "everyone"
const TEAMS = "teams"

export function AudienceField({ organization, teams, isOpenToEveryone, onChange }: AudienceFieldProps) {
  const classes = useOptionStyles()
  const everyone = `Everyone at ${organization}`
  const teamsOnly = describeTeamsOnly(teams.map(({ name }) => name))
  // Someone who takes the last team away wouldn't expect the project to open for everyone.
  const isForNobody = !isOpenToEveryone && teams.length === 0

  return (
    <Field
      label="Who can open it"
      validationMessage={isForNobody ? "Choose a team, or open it to everyone." : undefined}
    >
      <Dropdown
        value={isOpenToEveryone ? everyone : teamsOnly}
        selectedOptions={[isOpenToEveryone ? EVERYONE : TEAMS]}
        onOptionSelect={(_, { optionValue }) => onChange(optionValue !== TEAMS)}
      >
        <Option value={EVERYONE} text={everyone}>
          <span className={classes.option}>
            <Building20Regular />
            {everyone}
          </span>
        </Option>
        <Option value={TEAMS} text={teamsOnly}>
          <span className={classes.option}>
            <PeopleTeam20Regular />
            {teamsOnly}
          </span>
        </Option>
      </Dropdown>
    </Field>
  )
}
