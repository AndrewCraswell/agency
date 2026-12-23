import { Subtitle2 } from "@fluentui/react-components"
import { compact } from "es-toolkit"
import { joinNames } from "../../../../../shared/names.ts"
import { pickDifferent } from "../../../../../shared/pickDifferent.ts"
import { leadShot } from "../../../../../shared/state/review.ts"
import type { ComponentChanges } from "../../../changeGroups.ts"
import { useComponentCardStyles } from "./ComponentCard.styles.ts"
import { ExampleFan } from "./ExampleFan.tsx"
import { ReviewCard, type CardSelection } from "./ReviewCard.tsx"

export interface ComponentCardProps extends ComponentChanges {
  selection: CardSelection | null
  isSelecting: boolean
  onOpen: () => void
}

const HEIGHT = 208

/** Every changed story of one component, as one card. */
export function ComponentCard({ title, kind, changes, selection, isSelecting, onOpen }: ComponentCardProps) {
  const classes = useComponentCardStyles()

  return (
    <ReviewCard
      label={title}
      selectLabel={`Select every ${title} story`}
      title={title}
      subtitle={joinNames(changes.map(({ subtitle }) => subtitle))}
      kind={kind}
      height={HEIGHT}
      selection={selection}
      isSelecting={isSelecting}
      end={<Subtitle2 className={classes.count}>{changes.length}</Subtitle2>}
      onOpen={onOpen}
    >
      <ExampleFan shots={compact(pickDifferent(changes).map(leadShot))} />
    </ReviewCard>
  )
}
