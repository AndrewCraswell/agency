import { Button, Skeleton, SkeletonItem } from "@fluentui/react-components"
import {
  Checkmark20Filled,
  ChevronLeft20Regular,
  ChevronRight20Regular,
  DismissCircle20Regular
} from "@fluentui/react-icons"
import { useGetRunsQuery } from "../../../../shared/api/reviewApi.ts"
import { CardsSkeleton } from "../../../../shared/components/skeletons/CardsSkeleton.tsx"
import { ListSkeleton } from "../../../../shared/components/skeletons/ListSkeleton.tsx"
import { PanelSkeleton } from "../../../../shared/components/skeletons/PanelSkeleton.tsx"
import { Stage } from "../../../../shared/components/Stage/Stage.tsx"
import { useSetting } from "../../../../shared/hooks/useSetting.ts"
import { useCommentsPanel } from "../../useCommentsPanel.ts"
import { CommentsSkeleton } from "./Comments/CommentsSkeleton.tsx"
import { ReviewProgress } from "./ReviewProgress.tsx"
import { RunHeader } from "./RunHeader.tsx"
import { useRunSkeletonStyles } from "./RunSkeleton.styles.ts"

export interface RunSkeletonProps {
  runId: string
  /** The change that opens, or undefined for the overview. */
  changeId: string | undefined
}

const NO_PICTURES = { after: null, before: null, areas: [] }

/** The run's page while its changes load. The header comes first, because the list of runs already has it. */
export function RunSkeleton({ runId, changeId }: RunSkeletonProps) {
  const classes = useRunSkeletonStyles()
  const { data: runs } = useGetRunsQuery()
  const run = runs?.find(({ id }) => id === runId)
  const comments = useCommentsPanel()
  const [outlinesChanges] = useSetting("outlinesChanges")
  const isCompare = changeId !== undefined
  const page = isCompare ? "compare" : "overview"
  const hasChanges = run !== undefined && run.counts.changed > 0

  return (
    <>
      {run && (
        <>
          <RunHeader run={run} page={hasChanges ? page : undefined} changeId={changeId ?? run.preview[0]?.id} />
          {hasChanges && <ReviewProgress run={run} />}
        </>
      )}
      {isCompare ? (
        <div className={classes.compare}>
          <div className={classes.list}>
            <ListSkeleton />
          </div>
          <div className={classes.center}>
            <Skeleton aria-label="Loading the story" className={classes.title}>
              <SkeletonItem size={16} className={classes.titleLine} />
            </Skeleton>
            <Stage
              isLoading
              pictures={NO_PICTURES}
              label=""
              view="side"
              outlinesChanges={outlinesChanges}
              onOutlineChanges={() => undefined}
            >
              <Button appearance="subtle" icon={<ChevronLeft20Regular />} aria-label="Previous" disabled />
              <Button appearance="subtle" icon={<ChevronRight20Regular />} aria-label="Next" disabled />
              <Button
                appearance="subtle"
                size="large"
                icon={<DismissCircle20Regular />}
                disabled
                className={classes.reject}
              >
                Reject
              </Button>
              <Button
                appearance="primary"
                size="large"
                icon={<Checkmark20Filled />}
                disabled
                className={classes.approve}
              >
                Approve
              </Button>
            </Stage>
          </div>
          {comments.isOpen ? (
            <CommentsSkeleton />
          ) : (
            <aside aria-label="Details" className={classes.details}>
              <PanelSkeleton />
            </aside>
          )}
        </div>
      ) : (
        <div className={classes.overview}>
          <div className={classes.cards}>
            <CardsSkeleton label="Loading changes" />
          </div>
          {comments.isOpen && <CommentsSkeleton />}
        </div>
      )}
    </>
  )
}
