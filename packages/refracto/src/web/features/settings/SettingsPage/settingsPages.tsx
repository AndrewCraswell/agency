import {
  Alert20Filled,
  Alert20Regular,
  Building20Filled,
  Building20Regular,
  bundleIcon,
  Options20Filled,
  Options20Regular,
  PeopleCheckmark20Filled,
  PeopleCheckmark20Regular,
  PersonLink20Filled,
  PersonLink20Regular,
  PhoneDesktop20Filled,
  PhoneDesktop20Regular
} from "@fluentui/react-icons"
import type { ReactElement } from "react"

const PreferencesIcon = bundleIcon(Options20Filled, Options20Regular)
const NotificationsIcon = bundleIcon(Alert20Filled, Alert20Regular)
const AccountsIcon = bundleIcon(PersonLink20Filled, PersonLink20Regular)
const ReviewsIcon = bundleIcon(PeopleCheckmark20Filled, PeopleCheckmark20Regular)
const ProjectIcon = bundleIcon(PhoneDesktop20Filled, PhoneDesktop20Regular)
const OrganizationIcon = bundleIcon(Building20Filled, Building20Regular)

export const PERSONAL_PAGES = ["preferences", "notifications", "accounts"] as const
export const TEAM_PAGES = ["reviews", "project"] as const
export const ORGANIZATION_PAGES = ["organization"] as const
export const SETTINGS_PAGES = [...PERSONAL_PAGES, ...TEAM_PAGES, ...ORGANIZATION_PAGES] as const

export type SettingsPageName = (typeof SETTINGS_PAGES)[number]

export const settingsPages: Readonly<Record<SettingsPageName, { label: string; icon: ReactElement }>> = {
  preferences: { label: "Preferences", icon: <PreferencesIcon /> },
  notifications: { label: "Notifications", icon: <NotificationsIcon /> },
  accounts: { label: "Connected accounts", icon: <AccountsIcon /> },
  reviews: { label: "Reviews", icon: <ReviewsIcon /> },
  project: { label: "Project", icon: <ProjectIcon /> },
  organization: { label: "Organization", icon: <OrganizationIcon /> }
}
