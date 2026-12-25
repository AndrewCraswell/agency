import { and, eq } from "drizzle-orm"
import { drizzle } from "drizzle-orm/d1"
import { posts, providerAccounts } from "../../db/schema.ts"
import { organizationSchema, postSchema } from "../../domain/model.ts"
import { matchesAccount } from "../../domain/scheduling.ts"

export async function accountFor(
  db: D1Database,
  organizationId: string,
  workspaceId: string,
  accountId: string,
  postId?: string
) {
  const orm = drizzle(db)

  const rows = await orm
    .select({ data: providerAccounts.data })
    .from(providerAccounts)
    .where(and(eq(providerAccounts.organizationId, organizationId), eq(providerAccounts.workspaceId, workspaceId)))

  const accounts = rows.map((row) => organizationSchema.shape.accounts.element.parse(JSON.parse(row.data)))
  const account = accounts.find((item) => item.id === accountId)

  if (!account || !postId) {
    return account
  }

  const row = await orm
    .select({ data: posts.data })
    .from(posts)
    .where(and(eq(posts.organizationId, organizationId), eq(posts.workspaceId, workspaceId), eq(posts.id, postId)))
    .get()

  if (!row) {
    return
  }

  const post = postSchema.parse(JSON.parse(row.data))

  if (
    post.status === "Published" &&
    post.delivery?.[account.platform]?.status !== "Failed" &&
    matchesAccount(post, account, accounts)
  ) {
    return account
  }
}
