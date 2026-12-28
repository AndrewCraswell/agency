import { useNavigate } from "@tanstack/react-router"
import type { RunSummary } from "../../../../../review/model.ts"
import { useGetLastStepsQuery } from "../../../../shared/api/reviewApi.ts"
import { InlineMessage } from "../../../../shared/components/InlineMessage/InlineMessage.tsx"
import { blocksNothing } from "../../../projects/LastStepsPage/LastStepsPage.utils.ts"

/** A project with more runs than this isn't new. Whoever left the check out then meant it. */
const MOST_RUNS = 20

export interface FinishSetupProps {
  runs: readonly RunSummary[]
}

/** Leads back to the last steps of a new project, until its check counts. */
export function FinishSetup({ runs }: FinishSetupProps) {
  const navigate = useNavigate()

  // Each answer asks GitHub several times, so coming back to the window doesn't ask again.
  const { data: steps } = useGetLastStepsQuery(undefined, { skip: runs.length > MOST_RUNS, refetchOnFocus: false })

  if (!steps || !blocksNothing(steps)) {
    return null
  }

  return (
    <InlineMessage
      intent="info"
      action={{ label: "Finish setup", onClick: () => void navigate({ to: "/runs/last-steps" }) }}
    >
      Refracto doesn’t block anything yet.
    </InlineMessage>
  )
}
