import { mergeClasses, Nav, NavSectionHeader, Persona } from "@fluentui/react-components"
import { PeopleTeam20Regular } from "@fluentui/react-icons"
import { useGetProjectQuery } from "../../../../shared/api/reviewApi.ts"
import { squareOutline } from "../../../../shared/geometry.ts"
import { PERSONAL_PAGES, TEAM_PAGES, type SettingsPageName } from "../settingsPages.tsx"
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
        <NavSectionHeader as="h2" className={mergeClasses(classes.heading, classes.nextHeading)}>
          <Persona
            size="large"
            name={project?.name}
            secondaryText="Everyone on the team"
            avatar={{
              ...squareOutline,
              color: "brand",
              icon: <PeopleTeam20Regular />,
              initials: null,
              "aria-hidden": true
            }}
            primaryText={{ className: classes.name }}
          />
        </NavSectionHeader>
        {TEAM_PAGES.map((name) => (
          <SettingsNavItem key={name} name={name} isOpen={name === page} onOpen={onOpen} />
        ))}
      </Nav>
    </nav>
  )
}
