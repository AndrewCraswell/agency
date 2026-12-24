import { Navigate } from "@tanstack/react-router"
import type { RunDetails } from "../../../../../review/model.ts"
import { useReview } from "../../useReview.ts"
import { RunSkeleton } from "./RunSkeleton.tsx"

export interface OpenFirstChangeProps {
  run: RunDetails
}

/** Goes on to the first screenshot that needs a decision, and keeps whatever else the address asks for. */
export function OpenFirstChange({ run }: OpenFirstChangeProps) {
  const review = useReview(run)
  const [first] = review.ordered
  const shot = first && review.firstShot(first)

  return (
    <>
      <RunSkeleton runId={run.id} />
      {shot && (
        <Navigate
          replace
          to="/runs/$runId/$changeId"
          params={{ runId: run.id, changeId: first.id }}
          search={(current) => ({ ...current, mode: shot.id })}
        />
      )}
    </>
  )
}
