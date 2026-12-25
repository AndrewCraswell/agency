import { and, desc, eq, gt, isNull, or, sql } from "drizzle-orm"
import { drizzle } from "drizzle-orm/d1"
import {
  mailbox,
  simulatedMail,
  connectionEmails,
  connectionPortals,
  user,
  organizationMembers
} from "../../db/schema.ts"
import { prepared } from "./prepared.server.ts"

export type Message = typeof mailbox.$inferInsert

export function capture(db: D1Database, message: Message) {
  return prepared(db, drizzle(db).insert(mailbox).values(message).onConflictDoNothing())
}

export async function organizationRecipient(db: D1Database, organizationId: string) {
  const owner = await drizzle(db)
    .select({ email: user.email })
    .from(organizationMembers)
    .innerJoin(user, eq(user.id, organizationMembers.userId))
    .where(and(eq(organizationMembers.organizationId, organizationId), eq(organizationMembers.role, "Owner")))
    .get()

  return owner?.email
}

export async function messages(db: D1Database, organizationId: string, now: number) {
  const orm = drizzle(db)

  const [invitations, mail] = await Promise.all([
    orm
      .select({
        id: simulatedMail.id,
        recipient: simulatedMail.recipient,
        subject: simulatedMail.subject,
        content: simulatedMail.content,
        created: simulatedMail.created,
        topic: sql<string>`'connection'`
      })
      .from(simulatedMail)
      .innerJoin(connectionEmails, eq(connectionEmails.providerId, simulatedMail.id))
      .innerJoin(connectionPortals, eq(connectionPortals.id, connectionEmails.portal))
      .where(eq(connectionPortals.organizationId, organizationId))
      .orderBy(desc(simulatedMail.created))
      .limit(100),
    orm
      .select({
        id: mailbox.id,
        recipient: mailbox.recipient,
        subject: mailbox.subject,
        content: mailbox.content,
        created: mailbox.created,
        topic: mailbox.topic,
        attachment: mailbox.attachment
      })
      .from(mailbox)
      .where(and(eq(mailbox.organizationId, organizationId), or(isNull(mailbox.expires), gt(mailbox.expires, now))))
      .orderBy(desc(mailbox.created))
      .limit(100)
  ])

  return [...invitations, ...mail].sort((x, y) => y.created - x.created).slice(0, 100)
}
