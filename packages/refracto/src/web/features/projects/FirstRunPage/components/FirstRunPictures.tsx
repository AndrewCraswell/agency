import { mergeClasses } from "@fluentui/react-components"
import type { CaptureProgress } from "../../../../../review/model.ts"
import { CardGrid } from "../../../../shared/components/CardGrid/CardGrid.tsx"
import { Desk } from "../../../../shared/components/Desk/Desk.tsx"
import { PictureSheet } from "../../../../shared/components/PictureSheet/PictureSheet.tsx"
import { useFirstRunPicturesStyles } from "./FirstRunPictures.styles.ts"

const PLACES = 25
const HEIGHT = 124

/** What the empty places take their colors from. The order keeps neighbors apart in five columns. */
const KINDS = ["Navigation", "Actions", "Data display", "Overlays", "Inputs", "Data display", "Overlays"]

/** The first pictures, as they arrive. The places that wait for one are already there, so nothing moves. */
export function FirstRunPictures({ pictures }: Pick<CaptureProgress, "pictures">) {
  const classes = useFirstRunPicturesStyles()

  return (
    <div aria-hidden>
      <CardGrid minWidth={132} mostColumns={5}>
        {Array.from({ length: PLACES }, (_, index) => {
          const place = pictures[index]
          const picture = place?.picture

          return (
            <Desk
              key={index}
              kind={place?.kind ?? KINDS[index % KINDS.length] ?? ""}
              height={HEIGHT}
              className={mergeClasses(classes.place, !picture && classes.empty)}
            >
              {picture ? <PictureSheet picture={picture} width={128} height={92} /> : <span className={classes.ring} />}
            </Desk>
          )
        })}
      </CardGrid>
    </div>
  )
}
