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
  /** The line above already names it, so that only its subtitle shows. */
  isInside?: boolean
  /** A few words across from the title, such as "Dark only". */
  note?: string | null
  /** An icon at the end. */
  status?: ReactNode
  onOpen: () => void
}

export function PictureListItem(props: PictureListItemProps) {
  const { picture, kind, title, subtitle, isCurrent, isInside = false, note, status, onOpen } = props
  const classes = usePictureListItemStyles()

  return (
    <ListItem
      aria-current={isCurrent || undefined}
      className={mergeClasses(classes.item, isInside && classes.inside, isCurrent && classes.current)}
      onAction={onOpen}
    >
      <Thumbnail picture={picture} kind={kind} width={isInside ? 48 : 60} height={isInside ? 36 : 46} />
      <span className={classes.words}>
        <span className={classes.firstLine}>
          <Body1 wrap={false} truncate className={mergeClasses(classes.title, isCurrent && classes.currentTitle)}>
            {isInside ? subtitle : title}
          </Body1>
          {note && (
            <Quiet isSmall className={classes.note}>
              {note}
            </Quiet>
          )}
        </span>
        {!isInside && (
          <Quiet isSmall isTruncated>
            {subtitle}
          </Quiet>
        )}
      </span>
      {status}
    </ListItem>
  )
}
