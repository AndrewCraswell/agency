import { InteractionTag, InteractionTagPrimary } from "@fluentui/react-components"
import type { SearchKind, SearchResults } from "../../../../review/model.ts"
import { SEARCH_KINDS } from "../../../../review/search/kinds.ts"
import { formatNumber } from "../../../shared/format.ts"
import { KIND_LOOKS } from "../kindLooks.tsx"
import { useKindTagsStyles } from "./KindTags.styles.ts"

export interface KindTagsProps {
  /** How many match of each kind. Left out before someone searches. */
  counts: SearchResults["counts"] | undefined
  onChoose: (kind: SearchKind) => void
}

/** Limits the search to one kind. */
export function KindTags({ counts, onChoose }: KindTagsProps) {
  const classes = useKindTagsStyles()

  return (
    // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- A `fieldset` is for form fields, and these are buttons.
    <div role="group" aria-label="Only search" className={classes.tags}>
      {SEARCH_KINDS.filter((kind) => counts?.[kind] !== 0).map((kind) => {
        const { label, icon } = KIND_LOOKS[kind]

        return (
          <InteractionTag key={kind} size="small">
            <InteractionTagPrimary icon={icon} className={classes.tag} onClick={() => onChoose(kind)}>
              {label}
              {counts && <span className={classes.count}>{formatNumber(counts[kind])}</span>}
            </InteractionTagPrimary>
          </InteractionTag>
        )
      })}
    </div>
  )
}
