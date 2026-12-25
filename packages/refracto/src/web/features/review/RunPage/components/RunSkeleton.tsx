import { CompareLayout } from "../../../../shared/components/CompareLayout/CompareLayout.tsx"
import { useDetailsPanel } from "../../../../shared/components/CompareLayout/useDetailsPanel.ts"
import { ListSkeleton } from "../../../../shared/components/skeletons/ListSkeleton.tsx"
import { PanelSkeleton } from "../../../../shared/components/skeletons/PanelSkeleton.tsx"
import { Stage } from "../../../../shared/components/Stage/Stage.tsx"
import { useSetting } from "../../../../shared/hooks/useSetting.ts"
import { useCommentsPanel } from "../../useCommentsPanel.ts"
import { CommentsSkeleton } from "./Comments/CommentsSkeleton.tsx"
import { DecisionBarSkeleton } from "./Compare/DecisionBarSkeleton.tsx"

const NO_PICTURES = { after: null, before: null, areas: [] }

/** The comparison while the run loads, with everything where it will be. */
export function RunSkeleton() {
  const comments = useCommentsPanel()
  const panel = useDetailsPanel(comments)
  const [outlinesChanges] = useSetting("outlinesChanges")

  return (
    <CompareLayout
      title={null}
      panel={panel}
      side={comments.isOpen && <CommentsSkeleton />}
      list={<ListSkeleton />}
      details={<PanelSkeleton />}
    >
      <Stage
        isLoading
        pictures={NO_PICTURES}
        label=""
        view="side"
        outlinesChanges={outlinesChanges}
        onOutlineChanges={() => undefined}
      >
        <DecisionBarSkeleton isRoomy={panel.isRoomy} />
      </Stage>
    </CompareLayout>
  )
}
