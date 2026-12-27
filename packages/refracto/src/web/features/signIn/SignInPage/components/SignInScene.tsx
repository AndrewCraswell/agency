import { FluentProvider, mergeClasses, webLightTheme } from "@fluentui/react-components"
import { useMediaQuery } from "@mantine/hooks"
import type { ReactNode } from "react"
import { samples } from "../../../../shared/components/PictureFan/samples.ts"
import { PictureSpread } from "../../../../shared/components/PictureSpread/PictureSpread.tsx"
import { NARROW_QUERY } from "../layout.ts"
import { useSignInSceneStyles } from "./SignInScene.styles.ts"

export interface SignInSceneProps {
  /** Lies in front of the pictures, which are only a background then. */
  children?: ReactNode
}

const SHEETS = [samples.dialog, samples.card, samples.dropdown, samples.tabs, samples.buttons]

/** Around the middle, the outer ones reach over the edge. */
const PLACES = [
  { left: "84%", top: "15%", width: 420, height: 260, maxWidth: "58%", rotation: 5 },
  { left: "10%", top: "70%", width: 380, height: 300, maxWidth: "52%", rotation: -7 },
  { left: "22%", top: "9%", width: 340, height: 280, maxWidth: "46%", rotation: -6 },
  { left: "58%", top: "96%", width: 260, height: 240, maxWidth: "36%", rotation: -4 },
  { left: "92%", top: "84%", width: 380, height: 160, maxWidth: "52%", rotation: 6 }
]

const NARROW_PLACES = [
  { left: "58%", top: "64%", width: 320, height: 180, maxWidth: "66%", rotation: 4 },
  { left: "25%", top: "30%", width: 240, height: 190, maxWidth: "48%", rotation: -6 },
  { left: "82%", top: "22%", width: 220, height: 170, maxWidth: "42%", rotation: 6 },
  { left: "8%", top: "82%", width: 170, height: 150, maxWidth: "34%", rotation: -5 },
  { left: "38%", top: "96%", width: 240, height: 90, maxWidth: "50%", rotation: -4 }
]

export function SignInScene({ children }: SignInSceneProps) {
  const classes = useSignInSceneStyles()
  const isNarrow = useMediaQuery(NARROW_QUERY, false, { getInitialValueInEffect: false })

  return (
    <div aria-hidden className={classes.frame}>
      <PictureSpread
        sheets={SHEETS.map((picture) => ({ picture }))}
        places={isNarrow ? NARROW_PLACES : PLACES}
        className={mergeClasses(classes.pictures, Boolean(children) && classes.faded)}
        sheetClassName={classes.sheet}
      />
      {children && (
        <FluentProvider theme={webLightTheme} className={classes.provider}>
          {children}
        </FluentProvider>
      )}
    </div>
  )
}
