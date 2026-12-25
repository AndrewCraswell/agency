import { and, eq } from "drizzle-orm"
import { drizzle } from "drizzle-orm/d1"
import { decisionRecord } from "../../application/decideReview.ts"
import type { Commit } from "../../application/resourceChanges"
import { reviewDecisions, decisionTargets } from "../../db/schema.ts"
import { matchesAccount } from "../../domain/scheduling.ts"
import { organizationResources } from "./organizationResources.server.ts"
import { prepared } from "./prepared.server.ts"

export function saveDecision(
  db: D1Database,
  organizationId: string,
  workspaceId: string,
  actor: string,
  receipt: ReturnType<typeof decisionRecord>,
  created: number
) {
  const statements = [
    prepared(
      db,
      drizzle(db).insert(reviewDecisions).values({
        organizationId,
        workspaceId,
        id: receipt.id,
        review: receipt.reviewId,
        actor,
        decision: receipt.decision,
        revision: receipt.reviewRevision,
        nextAction: receipt.nextAction,
        created
      })
    )
  ]

  for (const stage of ["accepted", "remaining"] as const) {
    for (const [position, destination] of receipt[stage].entries()) {
      statements.push(
        prepared(
          db,
          drizzle(db)
            .insert(decisionTargets)
            .values({ organizationId, decision: receipt.id, destination, stage, position })
        )
      )
    }
  }

  return statements
}

export async function decisionDetails(db: D1Database, row: typeof reviewDecisions.$inferSelect) {
  const targets = await drizzle(db)
    .select()
    .from(decisionTargets)
    .where(and(eq(decisionTargets.organizationId, row.organizationId), eq(decisionTargets.decision, row.id)))
    .orderBy(decisionTargets.position)

  const byStage = (stage: string) => targets.filter((t) => t.stage === stage).map((t) => t.destination)

  return {
    id: row.id,
    reviewId: row.review,
    reviewRevision: row.revision,
    decision: row.decision,
    accepted: byStage("accepted"),
    remaining: byStage("remaining"),
    nextAction: row.nextAction
  }
}

export async function reviewStatements(db: D1Database, organizationId: string, batch: Commit) {
  const first = batch.reviews?.[0]

  if (!first) {
    return []
  }

  const workspaceId = first.post.workspaceId
  const accounts = await organizationResources(db, organizationId).accounts(workspaceId)

  return (batch.reviews ?? []).flatMap(({ post, actor, decision, channels }) => {
    const targets = accounts.filter((a) => matchesAccount(post, a, accounts))
    const accepted = targets.filter((a) => channels.includes(a.platform)).map((a) => a.id)
    const remaining = targets.filter((a) => post.clientReview?.includes(a.platform)).map((a) => a.id)
    const receipt = decisionRecord(post, decision, accepted, remaining)

    return saveDecision(db, organizationId, workspaceId, actor, receipt, Date.now())
  })
}
