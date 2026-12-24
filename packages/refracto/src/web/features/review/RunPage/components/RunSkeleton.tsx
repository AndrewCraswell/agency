import { Button, Skeleton, SkeletonItem } from "@fluentui/react-components"
import {
  Checkmark20Filled,
  ChevronDown20Regular,
  ChevronUp20Regular,
  DismissCircle20Regular,
  WeatherSnowflake20Regular
} from "@fluentui/react-icons"
import { useGetRunsQuery } from "../../../../shared/api/reviewApi.ts"
import { DetailHeader } from "../../../../shared/components/DetailHeader/DetailHeader.tsx"
import { ListSkeleton } from "../../../../shared/components/skeletons/ListSkeleton.tsx"
import { PanelSkeleton } from "../../../../shared/components/skeletons/PanelSkeleton.tsx"
import { Stage } from "../../../../shared/components/Stage/Stage.tsx"
import { useSetting } from "../../../../shared/hooks/useSetting.ts"
import { useCommentsPanel } from "../../useCommentsPanel.ts"
import { CommentsSkeleton } from "./Comments/CommentsSkeleton.tsx"
import { BACK_TO_RUNS, RunHeader } from "./RunHeader.tsx"
import { useRunSkeletonStyles } from "./RunSkeleton.styles.ts"

export interface RunSkeletonProps {
  runId: string
}

const NO_PICTURES = { after: null, before: null, areas: [] }

/** The run's page while its changes load. The header often comes first, because the list of runs already has it. */
export function RunSkeleton({ runId }: RunSkeletonProps) {
  const classes = useRunSkeletonStyles()
  const { data: runs } = useGetRunsQuery()
  const run = runs?.find(({ id }) => id === runId)
  const comments = useCommentsPanel()
  const [outlinesChanges] = useSetting("outlinesChanges")

  return (
    <>
      {run ? (
        <RunHeader run={run} isInReview={run.counts.changed > 0} />
      ) : (
        <DetailHeader
          back={BACK_TO_RUNS}
          title={
            <Skeleton aria-label="Loading the run" className={classes.name}>
              <SkeletonItem size={20} className={classes.nameLine} />
            </Skeleton>
          }
          facts={
            <Skeleton aria-hidden className={classes.facts}>
              <SkeletonItem size={16} className={classes.factsLine} />
            </Skeleton>
          }
        />
      )}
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
            <Button appearance="subtle" icon={<ChevronUp20Regular />} aria-label="Previous" disabled />
            <Button appearance="subtle" icon={<ChevronDown20Regular />} aria-label="Next" disabled />
            <Button
              appearance="subtle"
              size="large"
              icon={<WeatherSnowflake20Regular />}
              disabled
              className={classes.action}
            >
              Flaky
            </Button>
            <Button
              appearance="subtle"
              size="large"
              icon={<DismissCircle20Regular />}
              disabled
              className={classes.action}
            >
              Reject
            </Button>
            <Button appearance="primary" size="large" icon={<Checkmark20Filled />} disabled className={classes.approve}>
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
    </>
  )
}
