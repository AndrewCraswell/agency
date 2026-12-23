import type { Change, RunDetails, Verdict } from "../../../../../../review/model.ts"
import { CardGrid } from "../../../../../shared/components/CardGrid/CardGrid.tsx"
import { Section } from "../../../../../shared/components/Section/Section.tsx"
import { groupByComponent, MOST_SINGLE_CHANGES } from "../../../changeGroups.ts"
import type { Review, ReviewGroup } from "../../../useReview.ts"
import { ChangeCard } from "./ChangeCard.tsx"
import { cardSizes } from "./ChangeCard.utils.ts"
import { useChangeSectionStyles } from "./ChangeSection.styles.ts"
import { ComponentCard } from "./ComponentCard.tsx"
import { DecidedSummary } from "./DecidedSummary.tsx"
import type { CardSelection } from "./ReviewCard.tsx"

export interface ChangeSectionProps {
  run: RunDetails
  review: Review
  group: ReviewGroup
  selectedIds: readonly string[]
  onSelect: (changes: readonly Change[], isSelected: boolean) => void
  onOpen: (change: Change) => void
  onShowDecided: (verdict: Verdict) => void
}

const VERDICTS: readonly Verdict[] = ["rejected", "approved"]
const COMPONENT_WIDTH = 300
/** For changes that stand for many screenshots. */
const WIDE_WIDTH = 340
/** Four in a row, where three would leave one alone in the next. */
const NARROW_WIDTH = 290

/** One part of the overview. A few changes are cards, many are cards by component, and many finished ones are a line. */
export function ChangeSection(props: ChangeSectionProps) {
  const { run, review, group, selectedIds, onSelect, onOpen, onShowDecided } = props
  const { id, label, changes } = group
  const classes = useChangeSectionStyles()
  const isLong = changes.length > MOST_SINGLE_CHANGES
  const isSelecting = selectedIds.length > 0
  const canSelect = review.isLive && id !== "done" && id !== "known"

  function selectionOf(own: readonly Change[]): CardSelection | null {
    const count = own.filter((change) => selectedIds.includes(change.id)).length

    return canSelect
      ? {
          isSelected: count > 0 && count < own.length ? "mixed" : count > 0,
          onSelect: (isSelected) => onSelect(own, isSelected)
        }
      : null
  }

  if (isLong && id === "done") {
    return (
      <Section title={label}>
        <div className={classes.lines}>
          {VERDICTS.map((verdict) => {
            const decided = changes.filter((change) => review.verdictOf(change) === verdict)

            return (
              <DecidedSummary
                key={verdict}
                verdict={verdict}
                changes={decided}
                isEverything={decided.length === run.changes.length}
                onShowAll={() => onShowDecided(verdict)}
              />
            )
          })}
        </div>
      </Section>
    )
  }

  if (isLong) {
    return (
      <Section title={label}>
        <CardGrid minWidth={COMPONENT_WIDTH}>
          {groupByComponent(changes).map((component) => (
            <ComponentCard
              key={component.title}
              {...component}
              selection={selectionOf(component.changes)}
              isSelecting={isSelecting}
              onOpen={() => {
                const next = component.changes.find(review.isWaiting) ?? component.changes[0]

                if (next) {
                  onOpen(next)
                }
              }}
            />
          ))}
        </CardGrid>
      </Section>
    )
  }

  return (
    <Section title={label}>
      <CardGrid minWidth={findCardWidth(group, run.unit)}>
        {changes.map((change) => (
          <ChangeCard
            key={change.id}
            change={change}
            group={id}
            review={review}
            selection={selectionOf([change])}
            isSelecting={isSelecting}
            onOpen={() => onOpen(change)}
          />
        ))}
      </CardGrid>
    </Section>
  )
}

function findCardWidth({ id, changes }: ReviewGroup, unit: RunDetails["unit"]): number {
  if (unit === "screenshot") {
    return id === "done" ? NARROW_WIDTH : WIDE_WIDTH
  }

  return id === "attention" && changes.length > 1 && changes.length % 3 === 1 ? NARROW_WIDTH : cardSizes[id].width
}
