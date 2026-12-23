import { Body1Strong } from "@fluentui/react-components"
import type { Picture } from "../../../../review/model.ts"
import { Thumbnail } from "../Thumbnail/Thumbnail.tsx"
import { usePictureNameStyles } from "./PictureName.styles.ts"

export interface PictureNameProps {
  name: string
  kind: string
  picture: Picture | null
}

/** A component's picture and name, for the first column of a table. */
export function PictureName({ name, kind, picture }: PictureNameProps) {
  const classes = usePictureNameStyles()

  return (
    <span className={classes.root}>
      <Thumbnail picture={picture} kind={kind} />
      <Body1Strong wrap={false} truncate>
        {name}
      </Body1Strong>
    </span>
  )
}
