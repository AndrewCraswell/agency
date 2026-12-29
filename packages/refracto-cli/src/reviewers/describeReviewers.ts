import type { Reviewer } from "../project/loadDashboardRun.ts"
import type { RowGroup } from "../screens/drawGroups.ts"
import type { Row } from "../screens/drawRows.ts"
import { describeAge, firstLine } from "../viewRun.ts"

const STATES = {
  approved: { label: "Approved", tone: "good" },
  rejected: { label: "Rejected", tone: "failed" },
  waiting: { label: "Waiting", tone: "changed" }
} as const

/** What a script gets about someone who reviews a run. The README explains every field. */
export const describeReviewer = ({ person, state, answeredAt, isOptional, reason }: Reviewer) => ({
  ...person,
  state,
  answeredAt,
  optional: isOptional,
  reason
})

/** Groups the reviewers the way the dashboard does. */
export function groupReviewers(reviewers: readonly Reviewer[], now: Date): RowGroup[] {
  const groupOf = (name: string, isOptional: boolean): RowGroup[] => {
    const rows = reviewers.flatMap((one) => (one.isOptional === isOptional ? [describeRow(one, now)] : []))

    return rows.length > 0 ? [{ name, rows }] : []
  }

  return [...groupOf("Required", false), ...groupOf("Optional", true)]
}

function describeRow({ person, state, answeredAt, reason }: Reviewer, now: Date): Row {
  return {
    name: firstLine(person.name),
    details: [firstLine(reason ?? ""), answeredAt === null ? "" : describeAge(answeredAt, now)],
    marks: [STATES[state]]
  }
}

/** Says whom an approved run still waits for. Null when that is nobody but the one who asks. */
export function describeWaiting(reviewers: readonly Reviewer[]): string | null {
  const names = reviewers.flatMap(({ person, state, isOptional }) =>
    isOptional || state === "approved" ? [] : [firstLine(person.name)]
  )

  return names.length > 0 ? `Still waiting for ${new Intl.ListFormat("en").format(names)}.` : null
}
