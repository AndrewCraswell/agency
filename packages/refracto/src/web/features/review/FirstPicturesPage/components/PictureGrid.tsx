import { Button } from "@fluentui/react-components"
import { DocumentSearch32Regular } from "@fluentui/react-icons"
import { useNavigate } from "@tanstack/react-router"
import { plural } from "../../../../../plural.ts"
import type { RunDetails } from "../../../../../review/model.ts"
import { CardGrid } from "../../../../shared/components/CardGrid/CardGrid.tsx"
import { PictureCard } from "../../../../shared/components/PictureCard/PictureCard.tsx"
import { Placeholder } from "../../../../shared/components/Placeholder/Placeholder.tsx"
import { leadShot } from "../../../../shared/state/review.ts"
import type { ComponentChanges } from "../../changeGroups.ts"

export const GRID = { minWidth: 220, mostColumns: 5 } as const

export interface PictureGridProps {
  run: RunDetails
  components: readonly ComponentChanges[]
  onShowAll: () => void
}

/** Every component with one of its pictures. It opens at its first story. */
export function PictureGrid({ run, components, onShowAll }: PictureGridProps) {
  const navigate = useNavigate()

  if (components.length === 0) {
    return (
      <Placeholder
        isSmall
        icon={<DocumentSearch32Regular />}
        title="No components match"
        actions={<Button onClick={onShowAll}>Show all</Button>}
      />
    )
  }

  return (
    <CardGrid {...GRID}>
      {components.map(({ title, kind, changes }) => {
        const pictures = changes.map((change) => ({ change, picture: leadShot(change)?.after ?? null }))
        // One that didn't load can still have a picture, of its error.
        const working = pictures.filter(({ change }) => !change.shots.some(({ hasFailed }) => hasFailed))
        const first = working.find(({ picture }) => picture) ?? pictures[0]

        return (
          <PictureCard
            key={title}
            name={title}
            kind={kind}
            picture={first?.picture ?? null}
            fact={plural(changes.length, "story", "stories")}
            onOpen={() =>
              void navigate({
                to: "/runs/$runId/$changeId",
                params: { runId: run.id, changeId: first?.change.id ?? "" }
              })
            }
          />
        )
      })}
    </CardGrid>
  )
}
