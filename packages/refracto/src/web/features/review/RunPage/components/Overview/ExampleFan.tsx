import type { Shot } from "../../../../../../review/model.ts"
import { PictureSheet, sheetOf } from "../../../../../shared/components/PictureSheet/PictureSheet.tsx"
import { useExampleFanStyles } from "./ExampleFan.styles.ts"

export interface ExampleFanProps {
  shots: readonly Shot[]
}

const PLACES = [
  { left: "50%", top: "54%", width: 210, height: 136, rotation: 0 },
  { left: "27%", top: "42%", width: 170, height: 110, rotation: -4 },
  { left: "73%", top: "42%", width: 170, height: 110, rotation: 4 }
]

/** Three examples of a change that many stories share. */
export function ExampleFan({ shots }: ExampleFanProps) {
  const classes = useExampleFanStyles()

  return (
    <span className={classes.fan}>
      {shots.slice(0, PLACES.length).map((shot, index) => {
        const { left, top, width, height, rotation } = PLACES[index]!
        const sheet = sheetOf(shot)

        return (
          sheet && (
            <span
              key={shot.id}
              className={classes.place}
              style={{
                left,
                top,
                transform: `translate(-50%, -50%) rotate(${rotation}deg)`,
                zIndex: PLACES.length - index
              }}
            >
              <PictureSheet picture={sheet.picture} width={width} height={height} />
            </span>
          )
        )
      })}
    </span>
  )
}
