import { Body1Strong, Button, Card, Title3, tokens } from "@fluentui/react-components"
import { ArrowLeft20Regular, Warning24Filled } from "@fluentui/react-icons"
import type { Change, RunDetails } from "../../../../../review/model.ts"
import { useGetStoryQuery, useGetLinesQuery } from "../../../../shared/api/reviewApi.ts"
import { Hint } from "../../../../shared/components/Hint/Hint.tsx"
import { LoadError } from "../../../../shared/components/LoadError/LoadError.tsx"
import { Quiet } from "../../../../shared/components/Quiet/Quiet.tsx"
import { WindowedPages, PagePlaceholder } from "../../../../shared/components/WindowedPages.tsx"
import { usePageLink } from "../../../../shared/hooks/usePageLink.ts"
import { describeCause, haveAllNotLoaded, nameOf } from "../FirstPicturesPage.utils.ts"
import { useBrokenStoriesStyles } from "./BrokenStories.styles.ts"

export interface BrokenStoriesProps {
  run: RunDetails
  broken: readonly Change[]
  onBack: () => void
}

/** The stories that have no picture to approve, and what went wrong in each. */
export function BrokenStories({ run, broken, onBack }: BrokenStoriesProps) {
  const classes = useBrokenStoriesStyles()

  return (
    <>
      <div className={classes.top}>
        <Hint label="Back to all pictures">
          <Button appearance="subtle" icon={<ArrowLeft20Regular />} onClick={onBack} />
        </Hint>
        <Title3 as="h2" className={classes.title}>
          {(run.overview?.allFailedToLoad ?? haveAllNotLoaded(broken)) ? "Didn’t load" : "Need a fix"}
        </Title3>
      </div>
      {run.overview ? (
        <BrokenList id={run.id} />
      ) : (
        <ul className={classes.list}>
          {broken.map((change) => (
            <BrokenStory key={change.id} change={change} runId={run.id} />
          ))}
        </ul>
      )}
    </>
  )
}

interface OpenStoryButtonProps {
  runId: string
  change: Change
}

function OpenStoryButton({ runId, change }: OpenStoryButtonProps) {
  const classes = useBrokenStoriesStyles()
  const link = usePageLink({ to: "/runs/$runId/$changeId", params: { runId, changeId: change.id } })

  return (
    <Button as="a" {...link} aria-label={`Open story ${nameOf(change)}`} className={classes.open}>
      Open story
    </Button>
  )
}

function BrokenList({ id }: { id: string }) {
  const { currentData, error, refetch, isFetching } = useGetLinesQuery({
    id,
    search: { from: 0, count: 1, group: "attention", text: "", brokenOnly: true }
  })

  if (error) {
    return <LoadError subject="These stories" error={error} isRetrying={isFetching} onRetry={refetch} />
  }

  if (!currentData) {
    return <PagePlaceholder height={240} />
  }

  return (
    <WindowedPages
      count={currentData.groups.attention}
      pageSize={8}
      estimate={(amount) => amount * 100}
      render={(from, count, height) => <BrokenPage id={id} from={from} count={count} height={height} />}
    />
  )
}

function BrokenPage({ id, from, count, height }: { id: string; from: number; count: number; height: number }) {
  const classes = useBrokenStoriesStyles()

  const { currentData, error, refetch, isFetching } = useGetLinesQuery({
    id,
    search: { from, count, group: "attention", text: "", brokenOnly: true }
  })

  if (error) {
    return <LoadError subject="These stories" error={error} isRetrying={isFetching} onRetry={refetch} />
  }

  if (!currentData) {
    return <PagePlaceholder height={height} />
  }

  return (
    <ul className={classes.list}>
      {currentData.stories.map((row) => (
        <BrokenDetails key={row.id} id={id} storyId={row.id} />
      ))}
    </ul>
  )
}

function BrokenDetails({ id, storyId }: { id: string; storyId: string }) {
  const { currentData, error, refetch, isFetching } = useGetStoryQuery({ id, storyId })

  if (error) {
    return (
      <li>
        <LoadError subject="This story" error={error} isRetrying={isFetching} onRetry={refetch} />
      </li>
    )
  }

  if (!currentData) {
    return (
      <li>
        <PagePlaceholder height={90} />
      </li>
    )
  }

  return <BrokenStory change={currentData} runId={id} />
}

function BrokenStory({ runId, change }: OpenStoryButtonProps) {
  const classes = useBrokenStoriesStyles()

  return (
    <li key={change.id}>
      <Card orientation="horizontal" className={classes.card}>
        <span aria-hidden className={classes.picture}>
          <Warning24Filled color={tokens.colorStatusWarningForeground3} />
        </span>
        <span className={classes.words}>
          <Body1Strong block>{nameOf(change)}</Body1Strong>
          <Quiet>{describeCause(change)}</Quiet>
        </span>
        <OpenStoryButton runId={runId} change={change} />
      </Card>
    </li>
  )
}
