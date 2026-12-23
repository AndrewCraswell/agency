import { groupBy } from "es-toolkit"
import type { Change } from "../../../review/model.ts"

/** With more changes than this, a list shows them by component. */
export const MOST_SINGLE_CHANGES = 12

/** Every changed story of one component. */
export interface ComponentChanges {
  title: string
  kind: string
  changes: readonly Change[]
}

export function groupByComponent(changes: readonly Change[]): readonly ComponentChanges[] {
  return Object.entries(groupBy([...changes], ({ title }) => title)).map(([title, own]) => ({
    title,
    kind: own[0]?.kind ?? "",
    changes: own
  }))
}
