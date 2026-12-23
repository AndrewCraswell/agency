import { Caption1Strong, List, SearchBox } from "@fluentui/react-components"
import { useEffect, useId, useRef, useState } from "react"
import { Quiet } from "../Quiet/Quiet.tsx"
import { usePictureListStyles } from "./PictureList.styles.ts"
import { PictureListItem, type PictureListItemProps } from "./PictureListItem.tsx"

export interface PictureListEntry extends PictureListItemProps {
  id: string
}

export interface PictureListGroup {
  id: string
  label: string
  items: readonly PictureListEntry[]
}

export interface PictureListProps {
  label: string
  searchLabel: string
  groups: readonly PictureListGroup[]
}

/** Everything there is to look at, beside the pictures. It keeps the current one in sight. */
export function PictureList({ label, searchLabel, groups }: PictureListProps) {
  const classes = usePictureListStyles()
  const id = useId()
  const list = useRef<HTMLDivElement>(null)
  const [search, setSearch] = useState("")
  const text = search.trim().toLowerCase()
  const shown = groups
    .map((group) => ({
      ...group,
      items: group.items.filter(({ title, subtitle }) =>
        `${group.label} ${title} ${subtitle}`.toLowerCase().includes(text)
      )
    }))
    .filter(({ items }) => items.length > 0)
  const currentId = groups.flatMap(({ items }) => items).find(({ isCurrent }) => isCurrent)?.id

  useEffect(() => {
    list.current?.querySelector("[aria-current=true]")?.scrollIntoView({ block: "nearest" })
  }, [currentId])

  return (
    <nav aria-label={label} className={classes.root}>
      <div className={classes.search}>
        <SearchBox
          placeholder={searchLabel}
          aria-label={searchLabel}
          value={search}
          className={classes.searchBox}
          onChange={(_, { value }) => setSearch(value)}
        />
      </div>
      <div ref={list} className={classes.list}>
        {shown.length === 0 && <Quiet className={classes.empty}>Nothing matches</Quiet>}
        {shown.map((group) => (
          <div key={group.id} className={classes.group}>
            <Caption1Strong as="h2" id={`${id}${group.id}`} className={classes.heading}>
              {group.label}
            </Caption1Strong>
            <List aria-labelledby={`${id}${group.id}`} navigationMode="items">
              {group.items.map(({ id: itemId, ...item }) => (
                <PictureListItem key={itemId} {...item} />
              ))}
            </List>
          </div>
        ))}
      </div>
    </nav>
  )
}
