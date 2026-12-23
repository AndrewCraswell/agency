import type { Shot } from "../../../../../../review/model.ts"
import { sheetOf } from "../../../../../shared/components/PictureSheet/PictureSheet.tsx"
import { PictureSpread } from "../../../../../shared/components/PictureSpread/PictureSpread.tsx"

export interface ExampleFanProps {
  shots: readonly Shot[]
}

const PLACES = [
  { left: "50%", top: "54%", width: 210, height: 136, rotation: 0 },
  { left: "27%", top: "42%", width: 170, height: 110, rotation: -4 },
  { left: "73%", top: "42%", width: 170, height: 110, rotation: 4 }
]

/** Without others beside it, one picture has all the space. */
const ALONE = [{ left: "50%", top: "50%", width: 270, height: 160, rotation: 0 }]

/** Up to three examples of something that many stories share. */
export function ExampleFan({ shots }: ExampleFanProps) {
  const sheets = shots.flatMap((shot) => {
    const picture = sheetOf(shot)?.picture

    return picture ? [{ picture }] : []
  })

  return <PictureSpread sheets={sheets} places={sheets.length === 1 ? ALONE : PLACES} />
}
