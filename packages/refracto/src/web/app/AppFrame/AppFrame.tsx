import { Outlet } from "@tanstack/react-router"
import { useState } from "react"
import { useKeys } from "../../shared/hooks/useKeys.ts"
import { useAppFrameStyles } from "./AppFrame.styles.ts"
import { NavigationRail } from "./components/NavigationRail.tsx"
import { ShortcutsDialog } from "./components/ShortcutsDialog.tsx"
import { TopBar } from "./components/TopBar.tsx"

/** Every page has search on top, places on the left, and the page itself on one white sheet. */
export function AppFrame() {
  const classes = useAppFrameStyles()
  const [showsShortcuts, setShowsShortcuts] = useState(false)

  useKeys((key) => {
    if (key === "?") {
      setShowsShortcuts(true)
    }
  })

  return (
    <div className={classes.frame}>
      <TopBar onShowShortcuts={() => setShowsShortcuts(true)} />
      <div className={classes.body}>
        <NavigationRail />
        <main data-part="sheet" className={classes.sheet}>
          <Outlet />
        </main>
      </div>
      <ShortcutsDialog isOpen={showsShortcuts} onClose={() => setShowsShortcuts(false)} />
    </div>
  )
}
