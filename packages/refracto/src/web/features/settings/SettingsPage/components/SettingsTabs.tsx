import { Tab, TabList } from "@fluentui/react-components"
import { useMediaQuery } from "@mantine/hooks"
import { PHONE_QUERY } from "../../../../shared/media.ts"
import { SETTINGS_PAGES, settingsPages, type SettingsPageName } from "../settingsPages.tsx"
import { useHasOrganization } from "../useHasOrganization.ts"
import { useSettingsTabsStyles } from "./SettingsTabs.styles.ts"

export interface SettingsTabsProps {
  page: SettingsPageName
  onOpen: (page: SettingsPageName) => void
}

const showTab = (tab: HTMLElement | null) => tab?.scrollIntoView({ block: "nearest", inline: "center" })

/** The pages with settings, where there is no room for a list beside them. */
export function SettingsTabs({ page, onOpen }: SettingsTabsProps) {
  const classes = useSettingsTabsStyles()
  const hasOrganization = useHasOrganization() || page === "organization"
  const isPhone = useMediaQuery(PHONE_QUERY, false, { getInitialValueInEffect: false })

  function handleSelect<Input>(value: Input) {
    const next = SETTINGS_PAGES.find((name) => name === value)

    if (next) {
      onOpen(next)
    }
  }

  return (
    <TabList
      aria-label="Settings"
      size={isPhone ? "small" : "medium"}
      selectedValue={page}
      className={classes.tabs}
      onTabSelect={(_, { value }) => handleSelect(value)}
    >
      {SETTINGS_PAGES.filter((name) => name !== "organization" || hasOrganization).map((name) => (
        <Tab
          key={name}
          ref={name === page ? showTab : undefined}
          value={name}
          className={classes.tab}
          icon={isPhone ? undefined : settingsPages[name].icon}
        >
          {settingsPages[name].label}
        </Tab>
      ))}
    </TabList>
  )
}
