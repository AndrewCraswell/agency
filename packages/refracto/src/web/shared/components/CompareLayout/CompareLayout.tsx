import { Button, Skeleton, SkeletonItem, Subtitle2 } from "@fluentui/react-components"
import { PanelRight20Regular } from "@fluentui/react-icons"
import { useMediaQuery } from "@mantine/hooks"
import { useEffect, useRef, type ReactNode } from "react"
import { COVERING_QUERY } from "../../media.ts"
import { Hint } from "../Hint/Hint.tsx"
import { useCompareLayoutStyles } from "./CompareLayout.styles.ts"
import type { DetailsPanel } from "./useDetailsPanel.ts"

export interface CompareLayoutProps {
  /** Null while it loads. */
  title: string | null
  subtitle?: string
  /** Everything there is to compare. */
  list: ReactNode
  details: ReactNode
  /** A panel on the right, instead of the details. */
  side?: ReactNode
  panel: DetailsPanel
  /** Right after the title. */
  choice?: ReactNode
  /** How to compare the pictures. */
  views?: ReactNode
  /** What people do less often. */
  menu?: ReactNode
  /** The pictures. */
  children: ReactNode
}

/** A list on the left, the pictures in the middle, and what there is to know about them on the right. */
export function CompareLayout(props: CompareLayoutProps) {
  const { title, subtitle = "", list, details, side, panel, choice, views, menu, children } = props
  const { measure, isSmall, isOpen, showsList, toggle } = panel
  const showsDetails = isOpen && !side
  const isNarrow = useMediaQuery(COVERING_QUERY, false, { getInitialValueInEffect: false })
  const classes = useCompareLayoutStyles()
  const body = useRef<HTMLDivElement>(null)

  // On small screens the list lies below the pictures, which is where people come from.
  useEffect(() => {
    body.current?.scrollTo({ top: 0 })
  }, [title, subtitle])

  return (
    <div ref={measure} data-part="compare" className={classes.root}>
      <div ref={body} inert={isNarrow && Boolean(side)} className={isSmall ? classes.smallBody : classes.body}>
        {showsList && <div className={classes.list}>{list}</div>}
        <section
          aria-label={title === null ? undefined : `${title} ${subtitle}`}
          className={isSmall ? classes.smallCenter : classes.center}
        >
          {title === null ? (
            <Skeleton aria-label="Loading the story" className={classes.header}>
              <SkeletonItem size={16} className={classes.loadingTitle} />
            </Skeleton>
          ) : (
            <div data-part="story-header" className={classes.header}>
              <Subtitle2 as="h2" wrap={false} truncate className={classes.title}>
                {title}
                <span className={classes.subtitle}> {subtitle}</span>
              </Subtitle2>
              {choice && <span className={classes.secondRow}>{choice}</span>}
              <span className={classes.space} />
              {views && <span className={classes.secondRow}>{views}</span>}
              {menu}
              <Hint label={isOpen ? "Hide panel (I)" : "Show details (I)"}>
                <Button appearance="subtle" icon={<PanelRight20Regular />} onClick={toggle} />
              </Hint>
            </div>
          )}
          {children}
        </section>
        {showsDetails && (
          <aside
            ref={isSmall ? scrollTo : undefined}
            aria-label="Details"
            className={isSmall ? classes.smallDetails : classes.details}
          >
            {details}
          </aside>
        )}
        {isSmall && <div className={classes.smallList}>{list}</div>}
      </div>
      {side}
    </div>
  )
}

/** On small screens the details open below the pictures, where nobody would see them appear. */
function scrollTo(details: HTMLElement | null) {
  details?.scrollIntoView({ block: "start" })
}
