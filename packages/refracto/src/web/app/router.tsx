import { createRootRoute, createRoute, createRouter, redirect } from "@tanstack/react-router"
import { TERMINAL_PAGE } from "../../review/terminalSignIn.ts"
import { AccessibilityPage } from "../features/accessibility/AccessibilityPage/AccessibilityPage.tsx"
import { ProblemPage } from "../features/accessibility/ProblemPage/ProblemPage.tsx"
import { InboxPage } from "../features/inbox/InboxPage/InboxPage.tsx"
import { ComponentPage } from "../features/library/ComponentPage/ComponentPage.tsx"
import { LibraryPage } from "../features/library/LibraryPage/LibraryPage.tsx"
import { FirstRunPage } from "../features/projects/FirstRunPage/FirstRunPage.tsx"
import { LastStepsPage } from "../features/projects/LastStepsPage/LastStepsPage.tsx"
import { NewProjectPage } from "../features/projects/NewProjectPage/NewProjectPage.tsx"
import { ProjectsPage } from "../features/projects/ProjectsPage/ProjectsPage.tsx"
import { SetupPage } from "../features/projects/SetupPage/SetupPage.tsx"
import { TeamProjectsPage } from "../features/projects/TeamProjectsPage/TeamProjectsPage.tsx"
import { FirstPicturesPage } from "../features/review/FirstPicturesPage/FirstPicturesPage.tsx"
import { RunPage } from "../features/review/RunPage/RunPage.tsx"
import { RunsPage } from "../features/runs/RunsPage/RunsPage.tsx"
import { SettingsPage } from "../features/settings/SettingsPage/SettingsPage.tsx"
import { NewOrganizationPage } from "../features/signIn/NewOrganizationPage/NewOrganizationPage.tsx"
import { SignInPage } from "../features/signIn/SignInPage/SignInPage.tsx"
import { TerminalPage } from "../features/signIn/TerminalPage/TerminalPage.tsx"
import { OneTeamPage } from "../features/team/OneTeamPage/OneTeamPage.tsx"
import { TeamPage } from "../features/team/TeamPage/TeamPage.tsx"
import { AppFrame } from "./AppFrame/AppFrame.tsx"
import { AppRoot } from "./AppRoot.tsx"
import { NotFoundPage } from "./NotFoundPage.tsx"

const rootRoute = createRootRoute({ component: AppRoot })

const homeRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/",
  beforeLoad: () => {
    throw redirect({ to: "/runs", replace: true })
  }
})

const signInRoute = createRoute({ getParentRoute: () => rootRoute, path: "/sign-in", component: SignInPage })
const terminalRoute = createRoute({ getParentRoute: () => rootRoute, path: TERMINAL_PAGE, component: TerminalPage })

const newOrganizationRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/organizations/new",
  component: NewOrganizationPage
})

const frameRoute = createRoute({ getParentRoute: () => rootRoute, id: "frame", component: AppFrame })
const inFrame = { getParentRoute: () => frameRoute } as const

const projectsRoute = createRoute({ ...inFrame, path: "/projects", component: ProjectsPage })
const teamProjectsRoute = createRoute({ ...inFrame, path: "/projects/teams/$teamId", component: TeamProjectsPage })
const newProjectRoute = createRoute({ ...inFrame, path: "/projects/new", component: NewProjectPage })
const setupRoute = createRoute({ ...inFrame, path: "/projects/setup/$projectId", component: SetupPage })

const firstRunRoute = createRoute({
  ...inFrame,
  path: "/projects/setup/$projectId/first-run",
  component: FirstRunPage
})

const runsRoute = createRoute({ ...inFrame, path: "/runs", component: RunsPage })
const runRoute = createRoute({ ...inFrame, path: "/runs/$runId", component: RunPage })

const lastStepsRoute = createRoute({ ...inFrame, path: "/runs/last-steps", component: LastStepsPage })

const firstPicturesRoute = createRoute({
  ...inFrame,
  path: "/runs/$runId/first-pictures",
  component: FirstPicturesPage
})

const changeRoute = createRoute({ ...inFrame, path: "/runs/$runId/$changeId", component: RunPage })
const inboxRoute = createRoute({ ...inFrame, path: "/inbox", component: InboxPage })
const noticeRoute = createRoute({ ...inFrame, path: "/inbox/$noticeId", component: InboxPage })
const libraryRoute = createRoute({ ...inFrame, path: "/library", component: LibraryPage })
const componentRoute = createRoute({ ...inFrame, path: "/library/$componentId", component: ComponentPage })
const accessibilityRoute = createRoute({ ...inFrame, path: "/accessibility", component: AccessibilityPage })
const problemRoute = createRoute({ ...inFrame, path: "/accessibility/$problemId", component: ProblemPage })
const teamRoute = createRoute({ ...inFrame, path: "/team", component: TeamPage })
const oneTeamRoute = createRoute({ ...inFrame, path: "/team/$teamId", component: OneTeamPage })
const settingsRoute = createRoute({ ...inFrame, path: "/settings", component: SettingsPage })
const anyOtherRoute = createRoute({ ...inFrame, path: "$", component: NotFoundPage })

const routeTree = rootRoute.addChildren([
  homeRoute,
  signInRoute,
  terminalRoute,
  newOrganizationRoute,
  frameRoute.addChildren([
    projectsRoute,
    teamProjectsRoute,
    newProjectRoute,
    setupRoute,
    firstRunRoute,
    runsRoute,
    runRoute,
    lastStepsRoute,
    firstPicturesRoute,
    changeRoute,
    inboxRoute,
    noticeRoute,
    libraryRoute,
    componentRoute,
    accessibilityRoute,
    problemRoute,
    teamRoute,
    oneTeamRoute,
    settingsRoute,
    anyOtherRoute
  ])
])

export interface AppRouterOptions {
  /** What every address starts with. The app itself never sees it. */
  basepath: string
}

export function createAppRouter({ basepath }: AppRouterOptions) {
  return createRouter({ routeTree, basepath })
}

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof createAppRouter>
  }
}
