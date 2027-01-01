import { z } from "zod"
import { isOnMain } from "./engine/mainBranch.ts"

const DAY = 86_400_000

const durations = z
  .object({
    historyDays: z.int().positive().default(30),
    closedDays: z.int().nonnegative().default(0)
  })
  .strict()

export type HistoryState =
  | { state: "open" }
  | { state: "closed"; closedAt: string }
  | { state: "merged"; commit: string; closedAt: string }

type Revision = {
  pullRequest: HistoryState
  startedAt: string
  isLatestRun: boolean
  isLatestPreview: boolean
  mainCommits: ReadonlySet<string>
}

/** A deployment supplies durations once. The policy only needs facts about a run, never storage or a clock. */
export class RetentionPolicy {
  readonly historyDays: number
  readonly closedDays: number
  static readonly isOnMain = isOnMain
  static readonly compareRuns = new Intl.Collator("en", { numeric: true }).compare

  constructor(settings: z.input<typeof durations> = {}) {
    const parsed = durations.parse(settings)
    this.historyDays = parsed.historyDays
    this.closedDays = parsed.closedDays
  }

  static fromEnvironment(environment: Readonly<Record<string, string | undefined>>) {
    const days = (name: string) => {
      const value = environment[name]

      if (!value) {
        return undefined
      }

      if (!/^\d+$/.test(value)) {
        throw new Error(`${name} must be a whole number of days.`)
      }

      return Number(value)
    }

    return new RetentionPolicy({
      historyDays: days("REFRACTO_RETENTION_DAYS"),
      closedDays: days("REFRACTO_CLOSED_PR_DAYS")
    })
  }

  /** One complete Storybook stays live per open pull request, independently of its newest review. */
  static latestPreview(ids: readonly string[]) {
    return ids.toSorted(RetentionPolicy.compareRuns).at(-1)
  }

  decide({ pullRequest, startedAt, isLatestRun, isLatestPreview, mainCommits }: Revision, now: number) {
    if (pullRequest.state === "open") {
      const expired = Date.parse(startedAt) <= now - this.historyDays * DAY

      return { removeRun: expired && !isLatestRun && !isLatestPreview, removePreview: !isLatestPreview }
    }

    const promoted = pullRequest.state === "closed" || mainCommits.has(pullRequest.commit)
    const expired = Date.parse(pullRequest.closedAt) <= now - this.closedDays * DAY

    return { removeRun: promoted && expired, removePreview: true }
  }
}
