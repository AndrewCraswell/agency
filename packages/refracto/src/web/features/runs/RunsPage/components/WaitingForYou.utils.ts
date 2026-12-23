import { orderBy } from "es-toolkit"
import type { RunSummary } from "../../../../../review/model.ts"

export const WAITING_ORDERS = ["quickest", "newest", "oldest"] as const

export type WaitingOrder = (typeof WAITING_ORDERS)[number]

export function sortWaitingRuns(runs: readonly RunSummary[], order: WaitingOrder): RunSummary[] {
  return order === "quickest"
    ? orderBy(runs, [({ counts }) => counts.changed], ["asc"])
    : orderBy(runs, [({ startedAt }) => Date.parse(startedAt)], [order === "newest" ? "desc" : "asc"])
}
