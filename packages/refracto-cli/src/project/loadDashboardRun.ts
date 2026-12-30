import { CommandError } from "@better-apps/refracto/commandError"
import type { OwnDecisions, RunRecord } from "@better-apps/refracto/contracts/runRecord"
import { z } from "zod"
import { findRunId, missingRun } from "./findRun.ts"
import type { DashboardProject } from "./openDashboard.ts"
import { searchRuns } from "./searchRuns.ts"

const namedSchema = z.object({ id: z.string().regex(/^[\w-]+$/) })

const reviewerSchema = z.object({
  person: z.object({ id: z.string(), name: z.string(), email: z.string().nullable() }),
  state: z.enum(["waiting", "approved", "rejected"]),
  answeredAt: z.string().nullable(),
  isOptional: z.boolean(),
  reason: z.string().nullable()
})

export type Reviewer = z.infer<typeof reviewerSchema>

const decisionSchema = z.enum(["accepted", "rejected"]).optional()

const savedRunSchema = z.object({
  // The dashboard has checked the whole run before it saved it. Only the ID becomes the name of a folder here.
  run: z.custom<RunRecord>((value) => namedSchema.safeParse(value).success).nullable(),
  mine: z.record(z.string(), z.object({ image: decisionSchema, violations: decisionSchema })).nullable(),
  outcome: z.string(),
  replacedBy: z.string().nullable(),
  reviewers: z.array(reviewerSchema)
})

export interface DashboardRunRecord {
  run: RunRecord
  /**
   * What the signed-in person decided themself, by the key of each result. The run can also show what others decided. Null
   * where a run only has one answer, which the run shows.
   */
  mine: Readonly<Record<string, Pick<OwnDecisions, "image" | "violations">>> | null
  outcome: string
  /** The newest run of the branch, for a run that it replaced. */
  replacedBy: string | null
  /** Who reviews it, and what they said. */
  reviewers: readonly Reviewer[]
}

/** Loads a run from the dashboard, or the newest one. Fails while it still takes pictures. */
export async function loadDashboardRun(
  dashboard: DashboardProject,
  name: string | undefined
): Promise<DashboardRunRecord> {
  const id = await findNamedRun(dashboard, name)
  const response = await dashboard.ask(`runs/${encodeURIComponent(id)}/record`)

  if (!response) {
    throw missingRun(name ?? id)
  }

  const { run, ...rest } = await dashboard.read(response, savedRunSchema)

  if (run) {
    return { run, ...rest }
  }

  if (rest.outcome === "capturing") {
    throw new CommandError("This run is still taking pictures. Try again in a few minutes.", {
      code: "runNotFinished"
    })
  }

  throw new CommandError("This run stopped before it had results.", { code: "noRun", next: "refracto runs" })
}

/** Finds the ID of the run that someone means, or of the newest one. */
export const findNamedRun = (dashboard: DashboardProject, name: string | undefined) =>
  name === undefined ? findNewestRun(dashboard) : findRunId(dashboard, name)

async function findNewestRun(dashboard: DashboardProject): Promise<string> {
  const { runs } = await searchRuns(dashboard, { limit: 1 })
  const newest = runs.find(({ outcome }) => outcome !== "capturing") ?? runs[0]

  if (!newest) {
    throw new CommandError("This project has no runs yet.", { code: "noRun" })
  }

  return newest.id
}
