import { mergeClasses, Nav, NavSectionHeader, Persona } from "@fluentui/react-components"
import { Building20Regular, PeopleTeam20Regular } from "@fluentui/react-icons"
import type { ReactElement } from "react"
import { useGetOrganizationQuery, useGetProjectQuery } from "../../../../shared/api/reviewApi.ts"
import { squareOutline } from "../../../../shared/geometry.ts"
import { ORGANIZATION_PAGES, PERSONAL_PAGES, TEAM_PAGES, type SettingsPageName } from "../settingsPages.tsx"
import { useSettingsNavStyles } from "./SettingsNav.styles.ts"
import { SettingsNavItem } from "./SettingsNavItem.tsx"

export interface SettingsNavProps {
  page: SettingsPageName
  onOpen: (page: SettingsPageName) => void
}

/** The pages with settings, under the ones they are for. */
export function SettingsNav({ page, onOpen }: SettingsNavProps) {
  const classes = useSettingsNavStyles()
  const { data: project } = useGetProjectQuery()
  const { data: organization } = useGetOrganizationQuery()

  return (
    <nav aria-label="Settings" className={classes.place}>
      <Nav selectedValue={page} className={classes.nav}>
        <NavSectionHeader as="h2" className={classes.heading}>
          <Persona
            size="large"
            name={project?.me.name}
            secondaryText="Only you"
            avatar={{ color: project ? "colorful" : "neutral", "aria-hidden": true }}
            primaryText={{ className: classes.name }}
          />
        </NavSectionHeader>
        {PERSONAL_PAGES.map((name) => (
          <SettingsNavItem key={name} name={name} isOpen={name === page} onOpen={onOpen} />
        ))}
        <SharedHeading name={project?.name} scope="Everyone on the team" icon={<PeopleTeam20Regular />} />
        {TEAM_PAGES.map((name) => (
          <SettingsNavItem key={name} name={name} isOpen={name === page} onOpen={onOpen} />
        ))}
        {(organization || page === "organization") && (
          <>
            <SharedHeading
              name={organization?.name ?? "Your organization"}
              scope="Everyone in the organization"
              icon={<Building20Regular />}
            />
            {ORGANIZATION_PAGES.map((name) => (
              <SettingsNavItem key={name} name={name} isOpen={name === page} onOpen={onOpen} />
            ))}
          </>
        )}
      </Nav>
    </nav>
  )
}

interface SharedHeadingProps {
  /** Left out while it loads. */
  name?: string
  /** Who the settings below it are for. */
  scope: string
  icon: ReactElement
}

function SharedHeading({ name, scope, icon }: SharedHeadingProps) {
  const classes = useSettingsNavStyles()

  return (
    <NavSectionHeader as="h2" className={mergeClasses(classes.heading, classes.nextHeading)}>
      <Persona
        size="large"
        name={name}
        secondaryText={scope}
        avatar={{ ...squareOutline, color: "brand", icon, initials: null, "aria-hidden": true }}
        primaryText={{ className: classes.name }}
      />
    </NavSectionHeader>
  )
}
