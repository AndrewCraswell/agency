import { Navigate, useParams } from "@tanstack/react-router"
import { parseAsString, useQueryState } from "nuqs"
import type { RunDetails } from "../../../../../review/model.ts"
import { leadShot } from "../../../../shared/state/review.ts"
import { showsFirstPictures } from "../../FirstPicturesPage/FirstPicturesPage.utils.ts"
import { CapturingRun } from "./CapturingRun.tsx"
import { Compare } from "./Compare/Compare.tsx"
import { FailedRun } from "./FailedRun.tsx"
import { OpenFirstChange } from "./OpenFirstChange.tsx"
import { RunSkeleton } from "./RunSkeleton.tsx"
import { UnchangedRun } from "./UnchangedRun.tsx"

export interface RunBodyProps {
  /** Undefined while it loads. */
  run: RunDetails | undefined
  /** Called when nothing is left to decide. */
  onFinished: () => void
}

/** Everything below a run's header, which depends on how the run is going. */
export function RunBody({ run, onFinished }: RunBodyProps) {
  const { changeId } = useParams({ strict: false })
  const [mode] = useQueryState("mode", parseAsString)

  if (!run) {
    return <RunSkeleton />
  }

  if (run.outcome === "capturing") {
    return <CapturingRun run={run} />
  }

  if (run.outcome === "failed") {
    return <FailedRun run={run} />
  }

  // A run without changes can still have stories that already fail on the main branch.
  if (run.changes.length === 0) {
    return <UnchangedRun run={run} />
  }

  if (changeId === undefined && showsFirstPictures(run)) {
    return <Navigate replace to="/runs/$runId/first-pictures" params={{ runId: run.id }} />
  }

  const change = run.changes.find(({ id }) => id === changeId)
  const shot = change && (change.shots.find(({ id }) => id === mode) ?? leadShot(change))

  return change && shot ? (
    <Compare run={run} change={change} shot={shot} onFinished={onFinished} />
  ) : (
    <OpenFirstChange run={run} />
  )
}
