import { eq } from "drizzle-orm"
import { drizzle } from "drizzle-orm/d1"
import { hash } from "../../application/deliveryPolicy.ts"
import type { Account } from "../../application/organizationSession"
import type { OrganizationResources } from "../../application/ports"
import { organizationProjection } from "../../db/schema.ts"
import type { Organization } from "../../domain/model"

// Account connections and directory grants can change outside the document revision.
export async function workspaceTag(
  account: Account,
  revision: number,
  accounts: Organization["accounts"],
  due: number
) {
  const fingerprint = await hash(JSON.stringify([account, revision, accounts, due]))

  return 'W/"' + due + "-" + fingerprint + '"'
}

export async function unchangedWorkspace(
  db: D1Database,
  resources: OrganizationResources,
  account: Account,
  validator: string | null
) {
  const { session } = account
  const match = validator?.match(/^W\/"(\d{1,16})-[0-9a-f]{64}"$/)

  if (!session || !match) {
    return false
  }

  const due = Number(match[1])

  if (due && due <= Date.now()) {
    return false
  }

  const head = await drizzle(db)
    .select({ revision: organizationProjection.revision })
    .from(organizationProjection)
    .where(eq(organizationProjection.organizationId, session.organizationId))
    .get()

  if (!head) {
    return false
  }

  const accounts = session.access === "Reviewer" ? [] : await resources.accounts(session.workspaceId)

  return validator === (await workspaceTag(account, head.revision, accounts, due))
}
