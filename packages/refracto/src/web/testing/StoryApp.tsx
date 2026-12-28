import { createMemoryHistory, createRootRoute, createRoute, createRouter, RouterProvider } from "@tanstack/react-router"
import { createContext, use, useState, type ReactNode } from "react"
import { AppProviders } from "../app/AppProviders.tsx"
import { AppRoot } from "../app/AppRoot.tsx"

export interface StoryAppProps {
  /** Where the story is in the app, for components that read the address. */
  url: string
  children: ReactNode
}

/** The app's addresses, so that a page finds the same parameters as in the app. */
const PATHS = [
  "/",
  "/organizations/new",
  "/projects",
  "/projects/teams/$teamId",
  "/projects/new",
  "/projects/setup/$projectId",
  "/projects/setup/$projectId/first-run",
  "/runs",
  "/runs/$runId",
  "/runs/$runId/$changeId",
  "/inbox",
  "/inbox/$noticeId",
  "/library",
  "/library/$componentId",
  "/accessibility",
  "/accessibility/$problemId",
  "/team",
  "/team/$teamId",
  "/settings",
  "/sign-in",
  "/terminal"
]

const StoryContext = createContext<ReactNode>(null)

function StorySlot() {
  return use(StoryContext)
}

function createStoryRouter(url: string) {
  const root = createRootRoute({ component: AppRoot })
  const routes = PATHS.map((path) => createRoute({ getParentRoute: () => root, path, component: StorySlot }))

  return createRouter({
    routeTree: root.addChildren(routes),
    history: createMemoryHistory({ initialEntries: [url] })
  })
}

/** The app's own providers and addresses around one component. */
export function StoryApp({ url, children }: StoryAppProps) {
  const [router] = useState(() => createStoryRouter(url))

  return (
    <StoryContext value={children}>
      <AppProviders>
        <RouterProvider router={router} />
      </AppProviders>
    </StoryContext>
  )
}
