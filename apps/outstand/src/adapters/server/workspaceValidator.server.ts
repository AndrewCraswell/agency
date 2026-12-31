import { and, eq, gt, inArray } from "drizzle-orm"
import { drizzle } from "drizzle-orm/d1"
import { hash } from "../../application/deliveryPolicy.ts"
import type { Account } from "../../application/organizationSession"
import type { OrganizationResources } from "../../application/ports"
import { changedRows } from "../../application/workspaceRefresh.ts"
import { organizationProjection, resourceVersions as versions } from "../../db/schema.ts"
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

const workspaceValidator = /^W\/"(\d{1,16})-[0-9a-f]{64}"$/

// Only a full-organization reader may reuse rows. A reviewer can lose visibility
// of unchanged records when a different record or invitation changes.
export async function workspaceRefresh(
  db: D1Database,
  account: Account,
  tag: string | null,
  base: string | null,
  revision: number,
  document: Organization
) {
  const session = account.session
  const match = tag?.match(workspaceValidator)
  const since = Number(base)

  if (
    !session ||
    session.role === "Member" ||
    !match ||
    !base ||
    !Number.isSafeInteger(since) ||
    since < 0 ||
    since >= revision ||
    tag !== (await workspaceTag(account, since, document.accounts, Number(match[1])))
  ) {
    return { document }
  }

  const updates = await drizzle(db)
    .select({ kind: versions.kind, id: versions.id })
    .from(versions)
    .where(
      and(
        eq(versions.organizationId, session.organizationId),
        gt(versions.modified, since),
        inArray(versions.kind, ["posts", "media", "metrics", "conversations"])
      )
    )

  return changedRows(document, since, updates)
}

export async function unchangedWorkspace(
  db: D1Database,
  resources: OrganizationResources,
  account: Account,
  validator: string | null
) {
  const { session } = account
  const match = validator?.match(workspaceValidator)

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
