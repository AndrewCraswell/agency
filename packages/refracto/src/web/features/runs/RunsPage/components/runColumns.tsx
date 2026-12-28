import type { RunOutcome, RunSummary } from "../../../../../review/model.ts"
import { Age } from "../../../../shared/components/Age/Age.tsx"
import type { DataTableColumn } from "../../../../shared/components/DataTable/DataTable.tsx"
import { PersonLabel } from "../../../../shared/components/PersonLabel/PersonLabel.tsx"
import { countAnswers } from "../../../../shared/components/Reviewers/Reviewers.utils.ts"
import { RunReviewers } from "./RunReviewers.tsx"
import { RunStatus } from "./RunStatus.tsx"
import { RunTitle } from "./RunTitle.tsx"

/** What needs someone comes first. */
const URGENCY: readonly RunOutcome[] = [
  "review",
  "rejected",
  "failed",
  "capturing",
  "approved",
  "unchanged",
  "closed",
  "replaced"
]

export const runColumns: readonly DataTableColumn<RunSummary>[] = [
  {
    id: "title",
    label: "Run",
    flex: "1 1 340px",
    compare: (a, b) => a.title.localeCompare(b.title),
    render: (run) => <RunTitle run={run} />
  },
  {
    id: "status",
    label: "Status",
    flex: "0 0 158px",
    compare: (a, b) => URGENCY.indexOf(a.outcome) - URGENCY.indexOf(b.outcome),
    render: (run) => <RunStatus run={run} />
  },
  {
    id: "author",
    label: "Author",
    flex: "0 0 172px",
    isExtra: true,
    compare: (a, b) => (a.author?.name ?? "").localeCompare(b.author?.name ?? ""),
    render: ({ author }) => author && <PersonLabel person={author} />
  },
  {
    id: "reviewers",
    label: "Reviewers",
    flex: "0 0 148px",
    needsWideWindow: true,
    compare: (a, b) => countAnswers(a) - countAnswers(b),
    render: (run) => <RunReviewers run={run} />
  },
  {
    id: "started",
    label: "Started",
    flex: "0 0 112px",
    isExtra: true,
    // The newest is the first.
    compare: (a, b) => b.startedAt.localeCompare(a.startedAt),
    render: ({ startedAt }) => <Age time={startedAt} />
  }
]
