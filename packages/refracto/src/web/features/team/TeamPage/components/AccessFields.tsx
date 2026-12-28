import { Dropdown, Field, Option } from "@fluentui/react-components"
import type { OrganizationRole, NamedPlace } from "../../../../../review/model.ts"
import { TeamsField } from "../../../../shared/components/TeamsField/TeamsField.tsx"
import { guestRoles, memberRoles } from "../../roles.ts"
import { useInviteDialogStyles } from "./InviteDialog.styles.ts"
import { RoleChoice } from "./RoleChoice.tsx"

/** What the people who are invited can open and do. */
export interface Access {
  /** Lets someone from outside open what everyone in the organization can. */
  isMember: boolean
  projectId: string | null
  role: OrganizationRole
  teamIds: readonly string[]
}

export interface AccessFieldsProps {
  access: Access
  organization: string
  teams: readonly NamedPlace[]
  projects: readonly NamedPlace[]
  isOutside: boolean
  isGuest: boolean
  projectProblem: string | undefined
  onChange: (change: Partial<Access>) => void
}

export function AccessFields(props: AccessFieldsProps) {
  const { access, organization, teams, projects, isOutside, isGuest, projectProblem, onChange } = props
  const classes = useInviteDialogStyles()
  const project = projects.find(({ id }) => id === access.projectId)
  const memberLabel = `Same as everyone at ${organization}`

  return (
    <>
      {isOutside && (
        <Field label="Can open" className={isGuest ? undefined : classes.whole}>
          <Dropdown
            className={classes.choice}
            value={isGuest ? "Only one project" : memberLabel}
            selectedOptions={[isGuest ? "guest" : "member"]}
            onOptionSelect={(_, { optionValue }) => onChange({ isMember: optionValue === "member" })}
          >
            <Option value="guest" disabled={projects.length === 0}>
              Only one project
            </Option>
            <Option value="member">{memberLabel}</Option>
          </Dropdown>
        </Field>
      )}
      {isGuest && (
        <Field label="Project" validationMessage={projectProblem}>
          <Dropdown
            className={classes.choice}
            placeholder="Choose a project"
            value={project?.name ?? ""}
            selectedOptions={project ? [project.id] : []}
            onOptionSelect={(_, { optionValue }) => onChange({ projectId: optionValue ?? null })}
          >
            {projects.map(({ id, name }) => (
              <Option key={id} value={id}>
                {name}
              </Option>
            ))}
          </Dropdown>
        </Field>
      )}
      <Field label="Role" className={isGuest || teams.length === 0 ? classes.whole : undefined}>
        <RoleChoice
          className={classes.choice}
          roles={isGuest ? guestRoles : memberRoles}
          role={isGuest && access.role === "admin" ? "reviewer" : access.role}
          onChange={(role) => onChange({ role })}
        />
      </Field>
      {!isGuest && teams.length > 0 && (
        <TeamsField
          teams={teams}
          chosen={teams.filter(({ id }) => access.teamIds.includes(id))}
          onChange={(teamIds) => onChange({ teamIds })}
        />
      )}
    </>
  )
}
