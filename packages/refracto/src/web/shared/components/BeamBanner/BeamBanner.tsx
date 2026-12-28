import { Body2, FluentProvider, Title1, webDarkTheme, webLightTheme } from "@fluentui/react-components"
import { useMediaQuery } from "@mantine/hooks"
import type { ReactNode } from "react"
import type { Picture } from "../../../../review/model.ts"
import { PHONE_QUERY } from "../../media.ts"
import { PictureSpread } from "../PictureSpread/PictureSpread.tsx"
import { useBeamBannerStyles } from "./BeamBanner.styles.ts"

export interface BeamBannerProps {
  title: string
  children: ReactNode
  action: ReactNode
  /** The clearest one first, so that it lies on top. They only decorate the banner. */
  pictures: readonly Picture[]
}

/** Around the words, the outer ones reach over the edge of the card. */
const PLACES = [
  { left: "66%", top: "54%", width: 330, height: 200, maxWidth: "58%", rotation: 4 },
  { left: "24%", top: "44%", width: 240, height: 190, maxWidth: "42%", rotation: -7 },
  { left: "78%", top: "12%", width: 230, height: 180, maxWidth: "40%", rotation: 6 },
  { left: "38%", top: "90%", width: 280, height: 110, maxWidth: "48%", rotation: -5 },
  { left: "36%", top: "4%", width: 170, height: 150, maxWidth: "30%", rotation: -5 }
]

/** Below the words, no picture may reach up to them. */
const PHONE_PLACES = [
  { left: "66%", top: "64%", width: 220, height: 110, maxWidth: "62%", rotation: 4 },
  { left: "27%", top: "34%", width: 160, height: 130, maxWidth: "44%", rotation: -6 },
  { left: "76%", top: "25%", width: 130, height: 100, maxWidth: "38%", rotation: 5 },
  { left: "31%", top: "88%", width: 190, height: 70, maxWidth: "52%", rotation: -4 }
]

/** The one thing to do on a page that has nothing else yet. */
export function BeamBanner({ title, children, action, pictures }: BeamBannerProps) {
  const classes = useBeamBannerStyles()
  const isPhone = useMediaQuery(PHONE_QUERY, false, { getInitialValueInEffect: false })

  return (
    <FluentProvider theme={webDarkTheme} className={classes.provider}>
      <div className={classes.card}>
        <div className={classes.words}>
          <Title1 as="h2" className={classes.title}>
            {title}
          </Title1>
          <Body2>{children}</Body2>
          <FluentProvider theme={webLightTheme} className={classes.provider}>
            {action}
          </FluentProvider>
        </div>
        <PictureSpread
          sheets={pictures.map((picture) => ({ picture }))}
          places={isPhone ? PHONE_PLACES : PLACES}
          className={classes.pictures}
          sheetClassName={classes.sheet}
        />
      </div>
    </FluentProvider>
  )
}
