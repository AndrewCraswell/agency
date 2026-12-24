import type { ReactNode } from "react"
import { PictureSpread } from "../PictureSpread/PictureSpread.tsx"
import { FAN_WIDTH, usePictureFanStyles } from "./PictureFan.styles.ts"
import { samples, type SampleName } from "./samples.ts"

export interface PictureFanProps {
  /** The middle picture, then the ones to its left and right. */
  names: readonly [middle: SampleName, left: SampleName, right: SampleName]
  badge?: ReactNode
}

const PLACES = [
  { left: "50%", top: "56%", rotation: 0, width: 200, height: 156 },
  { left: "25%", top: "48%", rotation: -6, width: 160, height: 130 },
  { left: "75%", top: "48%", rotation: 6, width: 160, height: 130 }
] as const

/** Three pictures for a page that has nothing else to show. */
export function PictureFan({ names, badge }: PictureFanProps) {
  const classes = usePictureFanStyles()

  return (
    <div aria-hidden className={classes.fan}>
      <PictureSpread
        sheets={names.map((name) => ({ picture: samples[name] }))}
        places={PLACES.map((place) => ({ ...place, maxWidth: `${(100 * place.width) / FAN_WIDTH}%` }))}
        sheetClassName={classes.sheet}
      />
      {badge && <span className={classes.badge}>{badge}</span>}
    </div>
  )
}
