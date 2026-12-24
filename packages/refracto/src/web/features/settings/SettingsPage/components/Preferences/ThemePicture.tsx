import { FluentProvider, webDarkTheme, webLightTheme } from "@fluentui/react-components"
import { Logo } from "../../../../../shared/components/Logo/Logo.tsx"
import type { Preferences } from "../../../../../shared/state/preferences.ts"
import { dialogChange } from "../../settingsSamples.ts"
import { PicturePart } from "../PicturePart.tsx"
import { useThemePictureStyles } from "./ThemePicture.styles.ts"

export interface ThemePictureProps {
  theme: Preferences["theme"]
  outlinesChanges: boolean
}

/** The app in one theme. The screenshot in it stays as it is, because a theme never changes those. */
export function ThemePicture({ theme, outlinesChanges }: ThemePictureProps) {
  const classes = useThemePictureStyles()
  const { after, areas, frame } = dialogChange

  return (
    <FluentProvider theme={theme === "dark" ? webDarkTheme : webLightTheme} className={classes.fill}>
      <span className={classes.canvas}>
        <span className={classes.bar}>
          <Logo size={14} />
          <span className={classes.search} />
          <span className={classes.face} />
        </span>
        <span className={classes.rail}>
          <span className={classes.openPlace} />
          <span className={classes.place} />
          <span className={classes.place} />
          <span className={classes.place} />
        </span>
        <span className={classes.page}>
          <span className={classes.title} />
          <span className={classes.table}>
            <PicturePart
              picture={after}
              areas={outlinesChanges ? areas : []}
              frame={frame}
              className={classes.picture}
            />
          </span>
        </span>
      </span>
    </FluentProvider>
  )
}
