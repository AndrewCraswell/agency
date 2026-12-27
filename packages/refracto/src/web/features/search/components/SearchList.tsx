import { Listbox, OptionGroup } from "@fluentui/react-components"
import { useEffect } from "react"
import type { SearchResult } from "../../../../review/model.ts"
import { identifyResult } from "../../../shared/state/recentlyOpened.ts"
import type { GlobalSearchState } from "../useGlobalSearch.ts"
import { OpenedTile } from "./OpenedTile.tsx"
import { ResultOption } from "./ResultOption.tsx"
import { useSearchListStyles } from "./SearchList.styles.ts"

export interface SearchListProps {
  id: string
  search: GlobalSearchState
}

/** What someone can open, from the box above it. */
export function SearchList({ id, search }: SearchListProps) {
  const classes = useSearchListStyles()
  const { kind, isSearching, found, waiting, recent, active } = search
  const activeId = active ? `${id}-${identifyResult(active)}` : null

  useEffect(() => {
    if (activeId) {
      document.getElementById(activeId)?.scrollIntoView({ block: "nearest" })
    }
  }, [activeId])

  const describe = (result: SearchResult) => ({
    key: identifyResult(result),
    id: `${id}-${identifyResult(result)}`,
    isActive: result === active,
    onOpen: () => search.open(result)
  })

  const isMix = kind === null && found?.correctedText === null

  const options = found?.results.map((result) => {
    const { key, ...option } = describe(result)

    return (
      <ResultOption
        key={key}
        {...option}
        result={result}
        text={found.correctedText === null ? found.query.text : ""}
        isOneKind={kind !== null && !found.isElsewhere}
      />
    )
  })

  return (
    // Fluent's list remembers an entry of its own, which other results don't have. A new list also starts at the top.
    <Listbox
      key={isSearching ? `${found?.query.kind} ${found?.query.text}` : ""}
      id={id}
      aria-label="Results"
      tabIndex={-1}
      className={classes.list}
    >
      {isSearching && (isMix && options?.length ? <OptionGroup label="Best matches">{options}</OptionGroup> : options)}
      {!isSearching && waiting.length > 0 && (
        <OptionGroup label="Waiting for you" className={classes.group}>
          {waiting.map((result) => {
            const { key, ...option } = describe(result)

            return <ResultOption key={key} {...option} result={result} text="" isOneKind={false} />
          })}
        </OptionGroup>
      )}
      {!isSearching && recent.length > 0 && (
        <OptionGroup label="Opened recently">
          <div role="presentation" className={classes.tiles}>
            {recent.map((result) => {
              const { key, ...option } = describe(result)

              return <OpenedTile key={key} {...option} result={result} />
            })}
          </div>
        </OptionGroup>
      )}
    </Listbox>
  )
}
