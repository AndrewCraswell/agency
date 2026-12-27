import { mergeClasses, NavItem } from "@fluentui/react-components"
import { isPlainClick } from "../../../../shared/isPlainClick.ts"
import { projectAddress } from "../../../../shared/projectAddress.ts"
import { settingsPages, type SettingsPageName } from "../settingsPages.tsx"
import { useSettingsNavStyles } from "./SettingsNav.styles.ts"

export interface SettingsNavItemProps {
  name: SettingsPageName
  isOpen: boolean
  onOpen: (page: SettingsPageName) => void
}

export function SettingsNavItem({ name, isOpen, onOpen }: SettingsNavItemProps) {
  const classes = useSettingsNavStyles()
  const { icon, label } = settingsPages[name]

  return (
    <NavItem
      value={name}
      href={`${projectAddress}/settings?tab=${name}`}
      icon={icon}
      className={mergeClasses(classes.item, isOpen && classes.openItem)}
      onClick={(event) => {
        if (isPlainClick(event)) {
          event.preventDefault()
          onOpen(name)
        }
      }}
    >
      {label}
    </NavItem>
  )
}
