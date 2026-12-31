import { definePreview } from "@buildkitgg/storybook-config/preview"
import { configure } from "storybook/test"
import { createDemoSource } from "../demo/createDemoSource.ts"
import { demoRunParts } from "../demo/demoRunParts.ts"
import { createDemoSignIn } from "../demo/demoSignIn.ts"
import type { ReviewSource } from "../src/review/source.ts"
import { useDrafts } from "../src/web/shared/state/drafts.ts"
import { preferences } from "../src/web/shared/state/preferences.ts"
import { useRecentlyOpened } from "../src/web/shared/state/recentlyOpened.ts"
import { StoryApp } from "../src/web/testing/StoryApp.tsx"
import { network, serve } from "./network.ts"

// A test gives up on a missing element after one second, and a busy computer can need longer than that for the page alone.
configure({ asyncUtilTimeout: 5000 })

export default definePreview({
  parameters: {
    layout: "fullscreen",
    a11y: {
      config: {
        rules: [
          {
            // Fluent keeps the keyboard inside menus and dialogs with invisible elements. They pass focus on at once.
            id: "aria-hidden-focus",
            selector: '[aria-hidden="true"]:not([data-tabster-dummy])'
          }
        ]
      }
    }
  },
  globalTypes: {
    theme: {
      description: "Theme",
      toolbar: { title: "Theme", icon: "contrast", items: ["light", "dark"], dynamicTitle: true }
    }
  },
  initialGlobals: { theme: "light" },
  beforeAll() {
    network.enable()

    return () => network.disable()
  },
  beforeEach({ globals, parameters }) {
    const demo = createDemoSource({ isCrowded: parameters.isCrowded === true })
    // A story can replace part of the demo project to show a state that the demo isn't in.
    const change: ((demo: ReviewSource) => Partial<ReviewSource>) | undefined = parameters.source
    const overrides = change?.(demo)
    serve(
      { ...demo, ...(overrides?.loadRun && demoRunParts(overrides.loadRun)), ...overrides },
      parameters.signIn ?? createDemoSignIn()
    )
    useDrafts.setState({ drafts: {} })
    useRecentlyOpened.setState({ opened: {} })
    preferences.resetAll()
    preferences.set("theme", globals.theme === "dark" ? "dark" : "light")
  },
  decorators: [
    (Story, { id, parameters, globals }) => (
      <StoryApp key={`${id} ${globals.theme}`} url={parameters.url ?? "/runs"}>
        <Story />
      </StoryApp>
    )
  ]
})
