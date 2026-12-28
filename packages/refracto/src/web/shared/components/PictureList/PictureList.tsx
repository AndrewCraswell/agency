import { Caption1Strong, mergeClasses, SearchBox } from "@fluentui/react-components"
import { useEffect, useId, useRef, useState, type ReactNode } from "react"
import { Quiet } from "../Quiet/Quiet.tsx"
import { usePictureListStyles } from "./PictureList.styles.ts"
import type { PictureListItemProps } from "./PictureListItem.tsx"
import { PictureListItems } from "./PictureListItems.tsx"

export interface PictureListEntry extends PictureListItemProps {
  id: string
}

export interface PictureListGroup {
  id: string
  label: string
  items: readonly PictureListEntry[]
  /** Shows in place of the items, until someone searches. */
  summary?: ReactNode
}

export interface PictureListProps {
  label: string
  searchLabel: string
  groups: readonly PictureListGroup[]
  /** A group with more items than this shows one line for each title. */
  mostSingleItems?: number
  /** What comes after the last group, until someone searches. */
  end?: ReactNode
  /** Stays in sight below the list. */
  footer?: ReactNode
}

/** Everything there is to look at, beside the pictures. It keeps the current one in sight. */
export function PictureList(props: PictureListProps) {
  const { label, searchLabel, groups, mostSingleItems = Infinity, end, footer } = props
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

  const items = groups.flatMap((group) => group.items)
  const currentId = items.find(({ isCurrent }) => isCurrent)?.id
  const isSelecting = items.some(({ selection }) => selection?.isSelected)

  useEffect(() => {
    const link = list.current?.querySelector("[aria-current=page]")

    if (list.current && link) {
      scrollInto(list.current, link.closest("li") ?? link)
    }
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
      <div ref={list} className={mergeClasses(classes.list, !isSelecting && classes.quiet)}>
        {shown.length === 0 && <Quiet className={classes.empty}>Nothing matches</Quiet>}
        {shown.map((group) => {
          const headingId = `${id}${group.id}`

          return (
            <div key={group.id} className={classes.group}>
              <Caption1Strong as="h2" id={headingId} className={classes.heading}>
                {group.label}
              </Caption1Strong>
              {(text === "" && group.summary) || (
                <PictureListItems
                  labelledBy={headingId}
                  items={group.items}
                  isBundled={group.items.length > mostSingleItems}
                />
              )}
            </div>
          )
        })}
        {text === "" && end && <div className={classes.end}>{end}</div>}
      </div>
      {footer && <div className={classes.footer}>{footer}</div>}
    </nav>
  )
}

/** Brings an item into sight, and leaves the page around the list where it is. */
function scrollInto(list: HTMLElement, item: Element) {
  const { top, bottom } = item.getBoundingClientRect()
  const shown = list.getBoundingClientRect()

  if (top < shown.top) {
    list.scrollTop -= shown.top - top
  } else if (bottom > shown.bottom) {
    list.scrollTop += bottom - shown.bottom
  }
}
