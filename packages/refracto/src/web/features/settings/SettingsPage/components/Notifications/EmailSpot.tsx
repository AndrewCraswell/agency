import { Avatar } from "@fluentui/react-components"
import { PictureSheet } from "../../../../../shared/components/PictureSheet/PictureSheet.tsx"
import { tintOf } from "../../../../../shared/surfaces.ts"
import type { Sample } from "../../settingsSamples.ts"
import { useEmailSpotStyles } from "./EmailSpot.styles.ts"

export interface EmailSpotProps {
  sheet: Sample
  componentKind: string
  /** Who started the conversation. */
  author: string
  /** The spot that they talk about, as shares of the picture. */
  x: number
  y: number
}

const WIDEST = 352
const HIGHEST = 136

/** A picture with the spot that a conversation is about. */
export function EmailSpot({ sheet: { picture, areas }, componentKind, author, x, y }: EmailSpotProps) {
  const classes = useEmailSpotStyles()

  return (
    <div className={classes.table} style={{ background: tintOf(componentKind) }}>
      <span className={classes.picture}>
        <PictureSheet
          picture={picture}
          areas={areas}
          frame={[0, 0, picture.width, picture.height]}
          width={WIDEST}
          height={HIGHEST}
          maxScale={2}
        />
        <span className={classes.pin} style={{ left: `${100 * x}%`, top: `${100 * y}%` }}>
          <Avatar name={author} size={28} color="colorful" />
        </span>
      </span>
    </div>
  )
}
