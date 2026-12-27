import { Caption1, mergeClasses } from "@fluentui/react-components"
import { sum } from "es-toolkit"
import type { SearchKind, SearchResults } from "../../../../review/model.ts"
import { Keys } from "../../../shared/components/Keys/Keys.tsx"
import type { GlobalSearchState } from "../useGlobalSearch.ts"
import { KindTags } from "./KindTags.tsx"
import { SearchFailure } from "./SearchFailure.tsx"
import { SearchList } from "./SearchList.tsx"
import { SearchMessage } from "./SearchMessage.tsx"
import { useSearchPanelStyles } from "./SearchPanel.styles.ts"
import { SearchSkeleton } from "./SearchSkeleton.tsx"

export interface SearchPanelProps {
  listId: string
  search: GlobalSearchState
}

/** Everything below the search box. */
export function SearchPanel({ listId, search }: SearchPanelProps) {
  const classes = useSearchPanelStyles()
  const { kind, isSearching, isLoading, hasFailed, found, active } = search
  const counts = isSearching ? found?.counts : undefined
  const matchCount = counts && countMatches(counts, kind)
  const hiddenCount = found && kind && matchCount ? matchCount - found.results.length : 0

  return (
    <>
      {!kind && matchCount !== 0 && <KindTags counts={counts} onChoose={search.chooseKind} />}
      {found && matchCount === 0 && <SearchMessage found={found} onCorrect={search.changeText} />}
      {hasFailed && <SearchFailure isRetrying={search.isRetrying} onRetry={() => void search.retry()} />}
      {isLoading ? <SearchSkeleton /> : <SearchList id={listId} search={search} />}
      {active && !isLoading && (
        <div className={mergeClasses(classes.footer, hiddenCount === 0 && classes.onlyHint)}>
          <Caption1 className={classes.more}>
            {hiddenCount > 0 && `${hiddenCount.toLocaleString("en-US")} more. Keep typing to narrow it down.`}
          </Caption1>
          <span aria-hidden className={classes.hint}>
            <Caption1>Open</Caption1>
            <Keys keys={["Enter"]} />
          </span>
        </div>
      )}
    </>
  )
}

function countMatches(counts: SearchResults["counts"], kind: SearchKind | null): number {
  return kind ? counts[kind] : sum(Object.values(counts))
}
