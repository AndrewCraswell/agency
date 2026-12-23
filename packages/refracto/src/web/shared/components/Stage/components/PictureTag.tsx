import { mergeClasses, Tag } from "@fluentui/react-components"
import { usePictureTagStyles } from "./PictureTag.styles.ts"

export interface PictureTagProps {
  children: string
  /** Whether the picture it names is on top right now. */
  isActive?: boolean
}

export function PictureTag({ children, isActive = true }: PictureTagProps) {
  const classes = usePictureTagStyles()

  return (
    <Tag size="small" className={mergeClasses(classes.tag, isActive && classes.active)}>
      {children}
    </Tag>
  )
}
