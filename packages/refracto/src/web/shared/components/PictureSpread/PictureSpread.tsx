import { mergeClasses } from "@fluentui/react-components"
import { PictureSheet, type PictureSheetProps } from "../PictureSheet/PictureSheet.tsx"
import { usePictureSpreadStyles } from "./PictureSpread.styles.ts"

/** Where the middle of a picture is, and how much space it has. */
export interface SpreadPlace {
  left: string
  top: string
  width: number
  height: number
  /** Shrinks the picture where the spread is narrow. */
  maxWidth?: string
  /** In degrees. */
  rotation: number
}

export interface PictureSpreadProps {
  sheets: readonly Pick<PictureSheetProps, "areas" | "before" | "picture">[]
  /** One place for each picture, the one on top first. Pictures without a place are left out. */
  places: readonly SpreadPlace[]
  className?: string
  sheetClassName?: string
}

/** Pictures that lie on each other like prints on a desk. It is decoration: the text beside it says what it shows. */
export function PictureSpread({ sheets, places, className, sheetClassName }: PictureSpreadProps) {
  const classes = usePictureSpreadStyles()

  return (
    <span aria-hidden className={mergeClasses(classes.root, className)}>
      {places.slice(0, sheets.length).map(({ left, top, width, height, maxWidth, rotation }, index) => (
        <span
          key={`${left} ${top}`}
          className={classes.place}
          style={{
            left,
            top,
            maxWidth,
            transform: `translate(-50%, -50%) rotate(${rotation}deg)`,
            zIndex: places.length - index
          }}
        >
          <PictureSheet {...sheets[index]!} width={width} height={height} className={sheetClassName} />
        </span>
      ))}
    </span>
  )
}
