import type { RunSummary } from "../../../../../review/model.ts"
import { useGetLastStepsQuery } from "../../../../shared/api/reviewApi.ts"
import { InlineMessage } from "../../../../shared/components/InlineMessage/InlineMessage.tsx"
import { usePageLink } from "../../../../shared/hooks/usePageLink.ts"
import { blocksNothing } from "../../../projects/LastStepsPage/LastStepsPage.utils.ts"

/** A project with more runs than this isn't new. Whoever left the check out then meant it. */
const MOST_RUNS = 20

export interface FinishSetupProps {
  runs: readonly RunSummary[]
}

/** Leads back to the last steps of a new project, until its check counts. */
export function FinishSetup({ runs }: FinishSetupProps) {
  const link = usePageLink({ to: "/runs/last-steps" })

  // Each answer asks GitHub several times, so coming back to the window doesn't ask again.
  const { data: steps } = useGetLastStepsQuery(undefined, { skip: runs.length > MOST_RUNS, refetchOnFocus: false })

  if (!steps || !blocksNothing(steps)) {
    return null
  }

  return (
    <InlineMessage intent="info" action={{ label: "Finish setup", link }}>
      Refracto doesn’t block anything yet.
    </InlineMessage>
  )
}
