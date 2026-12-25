import { FluentProvider, Toaster, webDarkTheme, webLightTheme } from "@fluentui/react-components"
import { useMediaQuery } from "@mantine/hooks"
import { useState, type ReactNode } from "react"
import { ErrorBoundary } from "react-error-boundary"
import { Provider } from "react-redux"
import { TOASTER_ID } from "../shared/hooks/useNotify.tsx"
import { useSetting } from "../shared/hooks/useSetting.ts"
import { COVERING_QUERY } from "../shared/media.ts"
import { useMessageSpace } from "../shared/state/messageSpace.ts"
import { useAppStyles } from "./App.styles.ts"
import { CrashPage } from "./CrashPage.tsx"
import { createStore } from "./store.ts"

export interface AppProvidersProps {
  children: ReactNode
}

/** Beside the rail. */
const TOAST_OFFSET = { vertical: 20, horizontal: 100 }

/** In a small window, messages come from the top, because the picture and its buttons fill the rest of it. */
const SMALL_TOAST_OFFSET = { vertical: 0 }

/** Everything the app's parts expect around them. Stories and tests use it too. */
export function AppProviders({ children }: AppProvidersProps) {
  const [store] = useState(createStore)
  const [theme] = useSetting("theme")
  const taken = useMessageSpace((space) => space.taken)
  const isSmall = useMediaQuery(COVERING_QUERY, false, { getInitialValueInEffect: false })
  const classes = useAppStyles()

  return (
    // Fluent copies the provider's own classes onto its tooltips, menus, and dialogs, so the layout is on the element inside.
    <FluentProvider theme={theme === "dark" ? webDarkTheme : webLightTheme}>
      <div className={classes.app}>
        <ErrorBoundary FallbackComponent={CrashPage}>
          <Provider store={store}>{children}</Provider>
        </ErrorBoundary>
      </div>
      <Toaster
        toasterId={TOASTER_ID}
        position={isSmall ? "top" : "bottom-start"}
        offset={isSmall ? SMALL_TOAST_OFFSET : { ...TOAST_OFFSET, vertical: TOAST_OFFSET.vertical + taken }}
      />
    </FluentProvider>
  )
}
