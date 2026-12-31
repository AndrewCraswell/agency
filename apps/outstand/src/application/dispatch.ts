import type { Clock } from "./ports"

export type Job = {
  organizationId: string
  id: string
  post: string
  workspaceId: string
  actor: string
  destination: string
  platform: string
  version: string
  content: string
  attempt: string
  state: string
  retries: number
  lease: string
}

export type Outcome =
  | { state: "published"; url: string }
  | { state: "failed"; retryable: boolean }
  | { state: "unknown" | "needs_review" | "cancelled" | "held" }

export type Reference = Pick<Job, "organizationId" | "id">

export interface DeliveryStore {
  due(now: number, limit: number): Promise<Reference[]>
  claim(ref: Reference, now: number): Promise<Job | null>
  check(job: Job, now: number): Promise<"send" | "cancelled" | "held">
  finish(job: Job, outcome: Outcome, now: number): Promise<boolean>
}

export interface Publisher {
  send(job: Job): Promise<Outcome>
  reconcile(job: Job): Promise<Outcome>
}

export async function runDue(store: DeliveryStore, publisher: Publisher, clock: Clock, limit = 12) {
  const refs = await store.due(clock().getTime(), limit)
  let completed = 0

  for (const ref of refs) {
    const job = await store.claim(ref, clock().getTime())

    if (!job) {
      continue
    }

    let outcome: Outcome
    let sending = false

    try {
      if (job.state === "unknown") {
        outcome = await publisher.reconcile(job)
      } else {
        const action = await store.check(job, clock().getTime())
        sending = action === "send"
        outcome = action === "send" ? await publisher.send(job) : { state: action }
      }
    } catch {
      // A preflight outage is safe to retry. Once a send may have happened,
      // retry only the receipt lookup until the provider returns a decision.
      outcome = { state: job.state === "unknown" || sending ? "unknown" : "held" }
    }

    if (await store.finish(job, outcome, clock().getTime())) {
      completed++
    }
  }

  return completed
}
