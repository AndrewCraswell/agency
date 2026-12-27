import { Nav } from "@fluentui/react-components"
import {
  Accessibility24Filled,
  Accessibility24Regular,
  bundleIcon,
  Grid24Filled,
  Grid24Regular,
  History24Filled,
  History24Regular,
  Library24Filled,
  Library24Regular,
  MailInbox24Filled,
  MailInbox24Regular,
  People24Filled,
  People24Regular,
  Settings24Filled,
  Settings24Regular
} from "@fluentui/react-icons"
import { useLocation } from "@tanstack/react-router"
import { useGetNoticesQuery } from "../../../shared/api/reviewApi.ts"
import { useNavigationRailStyles } from "./NavigationRail.styles.ts"
import { RailItem } from "./RailItem.tsx"

const ProjectsIcon = bundleIcon(Grid24Filled, Grid24Regular)
const RunsIcon = bundleIcon(History24Filled, History24Regular)
const InboxIcon = bundleIcon(MailInbox24Filled, MailInbox24Regular)
const LibraryIcon = bundleIcon(Library24Filled, Library24Regular)
const AccessibilityIcon = bundleIcon(Accessibility24Filled, Accessibility24Regular)
const TeamIcon = bundleIcon(People24Filled, People24Regular)
const SettingsIcon = bundleIcon(Settings24Filled, Settings24Regular)

export function NavigationRail() {
  const classes = useNavigationRailStyles()
  const { data: notices = [] } = useGetNoticesQuery()
  const page = useLocation({ select: ({ pathname }) => `/${pathname.split("/")[1]}` })

  return (
    <nav aria-label="Main" className={classes.place}>
      <Nav data-part="rail" selectedValue={page} className={classes.rail}>
        <RailItem to="/projects" page={page} icon={<ProjectsIcon />}>
          Projects
        </RailItem>
        <RailItem to="/runs" page={page} icon={<RunsIcon />}>
          Runs
        </RailItem>
        <RailItem
          to="/inbox"
          page={page}
          icon={<InboxIcon />}
          count={notices.filter(({ isUnread }) => isUnread).length}
        >
          Inbox
        </RailItem>
        <RailItem to="/library" page={page} icon={<LibraryIcon />}>
          Library
        </RailItem>
        <RailItem to="/accessibility" page={page} icon={<AccessibilityIcon />}>
          Accessibility
        </RailItem>
        <RailItem to="/team" page={page} icon={<TeamIcon />}>
          Team
        </RailItem>
        <span className={classes.space} />
        <RailItem to="/settings" page={page} icon={<SettingsIcon />}>
          Settings
        </RailItem>
      </Nav>
    </nav>
  )
}
