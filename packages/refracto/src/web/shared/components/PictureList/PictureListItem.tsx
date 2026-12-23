import { Body1, ListItem, mergeClasses } from "@fluentui/react-components"
import type { ReactNode } from "react"
import type { Picture } from "../../../../review/model.ts"
import { Quiet } from "../Quiet/Quiet.tsx"
import { Thumbnail } from "../Thumbnail/Thumbnail.tsx"
import { usePictureListItemStyles } from "./PictureListItem.styles.ts"

export interface PictureListItemProps {
  picture: Picture | null
  kind: string
  title: string
  subtitle: string
  isCurrent: boolean
  /** An icon at the end. */
  status?: ReactNode
  onOpen: () => void
}

export function PictureListItem(props: PictureListItemProps) {
  const { picture, kind, title, subtitle, isCurrent, status, onOpen } = props
  const classes = usePictureListItemStyles()

  return (
    <ListItem
      aria-current={isCurrent || undefined}
      className={mergeClasses(classes.item, isCurrent && classes.current)}
      onAction={onOpen}
    >
      <Thumbnail picture={picture} kind={kind} width={60} height={46} />
      <span className={classes.words}>
        <Body1 wrap={false} truncate className={mergeClasses(isCurrent && classes.currentTitle)}>
          {title}
        </Body1>
        <Quiet isSmall isTruncated>
          {subtitle}
        </Quiet>
      </span>
      {status}
    </ListItem>
  )
}
