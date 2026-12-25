import {
  Button,
  InteractionTag,
  InteractionTagPrimary,
  SearchBox,
  Skeleton,
  SkeletonItem,
  Tab,
  TabList,
  TagGroup
} from "@fluentui/react-components"
import { AppsListDetail20Regular, Grid20Regular } from "@fluentui/react-icons"
import { Hint } from "../../../../shared/components/Hint/Hint.tsx"
import { circularOutline } from "../../../../shared/geometry.ts"
import { LIBRARY_TABS, type LibraryFilterState } from "../useLibraryFilters.ts"
import { useLibraryFiltersStyles } from "./LibraryFilters.styles.ts"

export interface LibraryFiltersProps {
  filters: LibraryFilterState
  /** Undefined while the components load. */
  kinds: readonly string[] | undefined
}

const EVERY_KIND = "Every kind"

/** While they load, in pixels. */
const KIND_WIDTHS = [82, 64, 58, 84, 74, 76, 96]

export function LibraryFilters({ filters, kinds }: LibraryFiltersProps) {
  const classes = useLibraryFiltersStyles()
  const isList = filters.layout === "list"

  return (
    <>
      <div className={classes.bar}>
        <TabList
          selectedValue={filters.show}
          className={classes.tabs}
          onTabSelect={(_, { value }) => {
            const tab = LIBRARY_TABS.find((option) => option.value === value)

            if (tab) {
              void filters.setShow(tab.value)
            }
          }}
        >
          {LIBRARY_TABS.map(({ value, label }) => (
            <Tab key={value} value={value}>
              {label}
            </Tab>
          ))}
        </TabList>
        <span className={classes.tools}>
          <SearchBox
            placeholder="Filter components"
            aria-label="Filter components"
            value={filters.filter}
            className={classes.search}
            onChange={(_, { value }) => filters.setFilter(value)}
          />
          <Hint label={isList ? "Show as pictures" : "Show as a list"}>
            <Button
              appearance="subtle"
              icon={isList ? <Grid20Regular /> : <AppsListDetail20Regular />}
              onClick={filters.toggleLayout}
            />
          </Hint>
        </span>
      </div>
      {!kinds && (
        <Skeleton aria-label="Loading kinds" className={classes.loadingKinds}>
          {KIND_WIDTHS.map((width) => (
            <SkeletonItem key={width} className={classes.kind} style={{ width }} />
          ))}
        </Skeleton>
      )}
      {kinds && kinds.length > 1 && (
        <TagGroup aria-label="Kind" className={classes.kinds}>
          {[null, ...kinds].map((kind) => {
            const isCurrent = filters.kind === kind

            return (
              <InteractionTag
                key={kind ?? EVERY_KIND}
                value={kind ?? EVERY_KIND}
                appearance={isCurrent ? "brand" : "outline"}
                {...circularOutline}
              >
                <InteractionTagPrimary aria-pressed={isCurrent} onClick={() => filters.setKind(kind)}>
                  {kind ?? EVERY_KIND}
                </InteractionTagPrimary>
              </InteractionTag>
            )
          })}
        </TagGroup>
      )}
    </>
  )
}
