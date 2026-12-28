import { Body1, Divider, Dropdown, Option } from "@fluentui/react-components"
import { Building20Regular, PeopleTeam20Regular } from "@fluentui/react-icons"
import { useDisclosure } from "@mantine/hooks"
import type { ProjectChange, ProjectDetails } from "../../../../../../review/model.ts"
import { useOptionStyles } from "../../../../../shared/components/option.styles.ts"
import { describeAudience } from "./audience.ts"
import { useAudienceChoiceStyles } from "./AudienceChoice.styles.ts"
import { OpenToEveryoneDialog } from "./OpenToEveryoneDialog.tsx"

/** No team has this ID, because theirs only have letters and digits. */
const EVERYONE = "*"

export interface AudienceChoiceProps {
  details: ProjectDetails
  onChange: (change: ProjectChange) => void
}

export function AudienceChoice({ details, onChange }: AudienceChoiceProps) {
  const classes = useAudienceChoiceStyles()
  const optionClasses = useOptionStyles()
  const [isAsking, asking] = useDisclosure()
  const { organization, teamIds, isOpenToEveryone, canChange } = details
  const audience = describeAudience(details)
  const everyone = `Everyone at ${organization.name}`

  if (!canChange) {
    return <Body1>{audience}</Body1>
  }

  function handleSelect(selected: readonly string[]) {
    const isForEveryone = selected.includes(EVERYONE)

    if (isForEveryone && !isOpenToEveryone) {
      asking.open()
    } else {
      onChange({ isOpenToEveryone: isForEveryone, teamIds: selected.filter((id) => id !== EVERYONE) })
    }
  }

  return (
    <>
      <Dropdown
        multiselect
        aria-label="Who can open it"
        className={classes.dropdown}
        value={audience}
        selectedOptions={[...(isOpenToEveryone ? [EVERYONE] : []), ...teamIds]}
        onOptionSelect={(_, { selectedOptions }) => handleSelect(selectedOptions)}
      >
        <Option value={EVERYONE} text={everyone}>
          <span className={optionClasses.option}>
            <Building20Regular />
            {everyone}
          </span>
        </Option>
        {organization.teams.length > 0 && <Divider aria-hidden className={classes.divider} />}
        {organization.teams.map(({ id, name }) => (
          <Option key={id} value={id} text={name}>
            <span className={optionClasses.option}>
              <PeopleTeam20Regular />
              {name}
            </span>
          </Option>
        ))}
      </Dropdown>
      {isAsking && (
        <OpenToEveryoneDialog
          details={details}
          onConfirm={() => onChange({ isOpenToEveryone: true })}
          onClose={asking.close}
        />
      )}
    </>
  )
}
