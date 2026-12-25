import type { AnalyticsSync, Observation } from "../domain/analytics"
import { applyAnalytics } from "../domain/measurements.ts"
import type { Organization } from "../domain/model"
import { failure, type ResourceWriter, type Snapshot } from "./ports.ts"
import { commitFor } from "./resourceChanges.ts"

export async function importMetrics(
  repository: ResourceWriter,
  state: Snapshot,
  input: AnalyticsSync,
  now: Date,
  sample: (w: Organization, now: Date) => Observation[]
) {
  if (input.revision > state.revision) {
    return failure("conflict")
  }

  const next = applyAnalytics(state.document, input, now, sample)

  if (next.error !== undefined) {
    return failure("invalid", next.error)
  }

  const previous = state.document.metrics

  if (previous.length === next.document.metrics.length && previous.every((r, i) => r === next.document.metrics[i])) {
    return state
  }

  if (JSON.stringify(next.document).length > 3900000) {
    return failure("tooLarge", "The workspace is full. Import fewer measurements.")
  }

  const committed = await repository.commit(commitFor(state, next.document, input.revision))

  if (committed === null) {
    return failure("conflict")
  }

  return { revision: committed, document: next.document }
}
