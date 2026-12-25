import { and, eq, sql } from "drizzle-orm"
import { drizzle } from "drizzle-orm/d1"
import { connected } from "../../application/deliveryPolicy.ts"
import { createCorrection, recoveryTargets, type Edit } from "../../application/deliveryRecovery.ts"
import { postDetails } from "../../application/organizationQueries.ts"
import type { Snapshot } from "../../application/ports"
import { commitFor } from "../../application/resourceChanges.ts"
import { deliveries, organizations } from "../../db/schema.ts"
import { channelVersion } from "../../domain/approval.ts"
import type { Organization } from "../../domain/model"
import type { Access } from "./organizationRoutes.server"
import { prepared } from "./prepared.server.ts"
import { guard, resourceStatements } from "./transactions.server.ts"

export async function prepareCorrection(
  { db, organizationId, actor }: Access,
  state: Snapshot,
  view: Organization,
  postId: string,
  edit: Edit,
  now: number
) {
  const next = structuredClone(state.document)
  const source = next.posts.find((p) => p.id === postId)

  if (!source || !view.posts.some((p) => p.id === postId)) {
    return "missing"
  }

  const matches = recoveryTargets(source, view.accounts, !actor).filter(
    (item) => item.channel === edit.channel && item.job?.attempt === edit.attempt
  )

  const [target] = matches

  if (matches.length !== 1 || source.revision !== edit.revision || !connected(target.account, now)) {
    return "conflict"
  }

  const { job, account } = target
  const post = createCorrection(next, source, target, edit, new Date(now))

  if (!post) {
    return "invalid"
  }

  // Pin policy as well as the source. A concurrent retry must win or lose the entire transaction.
  const statements = [
    guard(db, sql`EXISTS(SELECT 1 FROM ${organizations} WHERE id=${organizationId} AND revision=${state.revision})`)
  ]

  if (job) {
    statements.push(
      prepared(
        db,
        drizzle(db)
          .update(deliveries)
          .set({ state: "cancelled" })
          .where(
            and(
              eq(deliveries.organizationId, organizationId),
              eq(deliveries.workspaceId, post.workspaceId),
              eq(deliveries.post, source.id),
              eq(deliveries.platform, edit.channel),
              eq(deliveries.content, channelVersion(source, edit.channel)),
              eq(deliveries.destination, account.id),
              eq(deliveries.id, job.id),
              eq(deliveries.attempt, job.attempt),
              eq(deliveries.state, "failed"),
              eq(deliveries.retryable, 0)
            )
          )
      ),
      guard(db, sql`changes()=1`)
    )
  }

  statements.push(...resourceStatements(db, organizationId, commitFor(state, next)))

  return { workspaceId: post.workspaceId, body: await postDetails(post, view.accounts), statements }
}
