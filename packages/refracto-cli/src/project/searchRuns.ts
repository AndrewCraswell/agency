import { CommandError } from "@better-apps/refracto/commandError"
import type { RunOutcome } from "@better-apps/refracto/review/model"
import { MOST_FOUND_RUNS } from "@better-apps/refracto/review/schemas"
import { z } from "zod"
import type { DashboardProject } from "./openDashboard.ts"

/** The dashboard reads 30 runs for each question, so this goes back 300. */
const MOST_QUESTIONS = 10

/** The states that someone can look for, by the names that a script gets. */
export const RUN_STATES = [
  "review",
  "capturing",
  "approved",
  "rejected",
  "unchanged",
  "closed",
  "replaced"
] as const satisfies readonly RunOutcome[]

export type RunState = (typeof RUN_STATES)[number]

export const runSchema = z.object({
  id: z.string(),
  title: z.string(),
  branch: z.string(),
  pullRequest: z.object({ number: z.number(), url: z.string().nullable() }).nullable(),
  commit: z.object({ id: z.string().nullable() }),
  author: z.object({ name: z.string() }).nullable(),
  /** A newer dashboard can know more of them. */
  outcome: z.string(),
  startedAt: z.string(),
  /** How many pictures changed, and what people decided about them. */
  counts: z.object({ changed: z.number(), approved: z.number(), rejected: z.number(), open: z.number() })
})

export type DashboardRun = z.infer<typeof runSchema>

export interface RunQuestion {
  limit: number
  /** Only runs that are older than the one with this ID. */
  before?: string | undefined
  branch?: string | undefined
  pullRequest?: number | undefined
  commit?: string | undefined
  author?: string | undefined
  states?: readonly RunState[] | undefined
}

export interface RunPage {
  runs: readonly DashboardRun[]
  /** The ID to go on before. Null when there are no more runs. */
  next: string | null
}

/** Finds the newest runs that fit. It stops after some hundred runs, and then says where to go on. */
export async function searchRuns(dashboard: DashboardProject, question: RunQuestion): Promise<RunPage> {
  const runs: DashboardRun[] = []
  let { before } = question

  for (let asked = 0; asked < MOST_QUESTIONS; asked += 1) {
    const path = describeQuestion({
      ...question,
      before,
      limit: Math.min(MOST_FOUND_RUNS, question.limit - runs.length)
    })

    const response = await dashboard.ask(path)

    if (!response) {
      throw new CommandError("You can't open this project anymore, or it's gone.", { code: "projectNotFound" })
    }

    runs.push(...(await dashboard.read(response, z.array(runSchema))))
    const next = readNext(response.headers.get("link"))

    if (next === null || runs.length >= question.limit) {
      return { runs, next }
    }

    before = next
  }

  return { runs, next: before ?? null }
}

function describeQuestion({ limit, states = [], pullRequest, ...texts }: RunQuestion): string {
  const parameters = new URLSearchParams({ limit: String(limit) })

  if (pullRequest !== undefined) {
    parameters.set("pullRequest", String(pullRequest))
  }

  for (const [name, value] of Object.entries(texts)) {
    if (value !== undefined) {
      parameters.set(name, value)
    }
  }

  for (const state of states) {
    parameters.append("state", state)
  }

  return `runs?${parameters}`
}

/** The next page is in the header, such as `<?limit=20&before=…>; rel="next"`. */
function readNext(link: string | null): string | null {
  const [, query] = /<\?([^>]*)>;\s*rel="next"/.exec(link ?? "") ?? []

  return query === undefined ? null : new URLSearchParams(query).get("before")
}
