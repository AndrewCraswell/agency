import { Body1, Button, ListItem, mergeClasses } from "@fluentui/react-components"
import { ChevronDown20Regular, ChevronRight20Regular } from "@fluentui/react-icons"
import { uniqBy } from "es-toolkit"
import { useState } from "react"
import { Quiet } from "../Quiet/Quiet.tsx"
import { Thumbnail } from "../Thumbnail/Thumbnail.tsx"
import type { PictureListEntry } from "./PictureList.tsx"
import { usePictureListBundleStyles } from "./PictureListBundle.styles.ts"
import { PictureListItem } from "./PictureListItem.tsx"
import { useItemCheckbox, type ItemSelection } from "./useItemCheckbox.ts"

export interface PictureListBundleProps {
  title: string
  items: readonly PictureListEntry[]
}

/**
 * Items with the same title. It opens on its own around the current one. At first, only items that look different from
 * each other show.
 */
export function PictureListBundle({ title, items }: PictureListBundleProps) {
  const classes = usePictureListBundleStyles()
  const [choice, setChoice] = useState<boolean | null>(null)
  const [showsAll, setShowsAll] = useState(false)
  const isCurrent = items.some((item) => item.isCurrent)
  const isOpen = choice ?? isCurrent
  const different = uniqBy(items, ({ picture, id }) => picture?.url ?? id)
  const shown = showsAll ? items : items.filter((item) => item.isCurrent || different.includes(item))
  const hiddenCount = items.length - shown.length
  const { itemProps, selectedClass } = useItemCheckbox(`every ${title}`, selectAll(items))

  return (
    <>
      <ListItem
        {...itemProps}
        tabIndex={0}
        aria-expanded={isOpen}
        className={mergeClasses(classes.heading, selectedClass)}
        onAction={() => setChoice(!isOpen)}
      >
        <Thumbnail picture={items[0]?.picture ?? null} kind={items[0]?.kind ?? ""} width={52} height={40} />
        <Body1 wrap={false} truncate className={mergeClasses(classes.title, isCurrent && classes.currentTitle)}>
          {title}
        </Body1>
        <Quiet>{items.length}</Quiet>
        {isOpen ? (
          <ChevronDown20Regular className={classes.chevron} />
        ) : (
          <ChevronRight20Regular className={classes.chevron} />
        )}
      </ListItem>
      {isOpen && shown.map(({ id, ...item }) => <PictureListItem key={id} {...item} isInside />)}
      {isOpen && hiddenCount > 0 && (
        <li>
          <Button size="small" appearance="subtle" className={classes.more} onClick={() => setShowsAll(true)}>
            Show {hiddenCount} more
          </Button>
        </li>
      )}
    </>
  )
}

/** Selects every item that people can select, also those that don't show yet. */
function selectAll(items: readonly PictureListEntry[]): ItemSelection | undefined {
  const selections = items.flatMap(({ selection }) => selection ?? [])
  const count = selections.filter(({ isSelected }) => isSelected).length

  return selections.length === 0
    ? undefined
    : {
        isSelected: count === selections.length || (count > 0 && "mixed"),
        onSelect: (isSelected) => selections.forEach(({ onSelect }) => onSelect(isSelected))
      }
}
