import { findComponentId } from "../../../../../../review/findComponentId.ts"
import type { RunDetails } from "../../../../../../review/model.ts"
import type { Screenshot } from "../../../../../../review/verdicts.ts"
import type { OpenedResult } from "../../../../../shared/state/recentlyOpened.ts"

/** Describes a story of a run for the search, which opens it in that run again. */
export function describeOpened({ id }: Pick<RunDetails, "id">, { change, shot }: Screenshot): OpenedResult {
  return {
    kind: "stories",
    story: {
      id: change.id,
      name: change.subtitle,
      component: { id: findComponentId(change.id), name: change.title, kind: change.kind },
      openChange: { runId: id, changeId: change.id }
    },
    picture: shot.after ?? shot.before
  }
}
