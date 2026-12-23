import { PictureSpread, type SpreadPlace } from "../../../../../shared/components/PictureSpread/PictureSpread.tsx"
import type { Sample } from "../../settingsSamples.ts"
import { useEmailRunStyles } from "./EmailRun.styles.ts"

export interface EmailRunProps {
  sheets: readonly Sample[]
}

const places: readonly SpreadPlace[] = [
  { left: "50%", top: "52%", width: 200, height: 124, rotation: 0 },
  { left: "20%", top: "50%", width: 140, height: 96, rotation: -6 },
  { left: "80%", top: "50%", width: 140, height: 96, rotation: 6 }
]

/** The first pictures of a run. */
export function EmailRun({ sheets }: EmailRunProps) {
  const classes = useEmailRunStyles()

  return (
    <div className={classes.beam}>
      <PictureSpread sheets={sheets} places={places} sheetClassName={classes.sheet} />
    </div>
  )
}
