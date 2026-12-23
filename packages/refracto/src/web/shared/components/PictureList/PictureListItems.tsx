import { List, mergeClasses } from "@fluentui/react-components"
import { groupBy } from "es-toolkit"
import type { PictureListEntry } from "./PictureList.tsx"
import { PictureListBundle } from "./PictureListBundle.tsx"
import { PictureListItem } from "./PictureListItem.tsx"
import { usePictureListItemsStyles } from "./PictureListItems.styles.ts"

export interface PictureListItemsProps {
  labelledBy: string
  items: readonly PictureListEntry[]
  /** Shows one line for each title, instead of one for each item. */
  isBundled: boolean
}

export function PictureListItems({ labelledBy, items, isBundled }: PictureListItemsProps) {
  const classes = usePictureListItemsStyles()

  return (
    <List aria-labelledby={labelledBy} navigationMode="items" className={mergeClasses(isBundled && classes.bundles)}>
      {isBundled
        ? Object.entries(groupBy([...items], ({ title }) => title)).map(([title, own]) => (
            <PictureListBundle key={title} title={title} items={own} />
          ))
        : items.map(({ id, ...item }) => <PictureListItem key={id} {...item} />)}
    </List>
  )
}
