import { and, eq, desc, sql } from "drizzle-orm"
import { drizzle } from "drizzle-orm/d1"
import { z } from "zod"
import { hash } from "../../application/deliveryPolicy.ts"
import { mailbox, outbox } from "../../db/schema.ts"
import { clientCopy, type ClientCopy } from "../../domain/clientCopy.ts"
import type { Organization } from "../../domain/model"
import { reportRecipients } from "../../domain/reportRecipients.ts"
import { enabled } from "../../domain/reportSettings.ts"
import { captureResults } from "../../domain/reportSnapshot.ts"
import { problem, reply } from "./http.server.ts"
import { capture } from "./mailbox.server.ts"

type Row = Organization["reports"][number]

type Render = (copy: ClientCopy) => Promise<string>

function mailPrefix(report: string) {
  return "report-" + report.length + "-" + report + "-"
}

export async function previewHistory(db: D1Database, organizationId: string, workspaceId: string, report: string) {
  const prefix = mailPrefix(report)

  const entries = await drizzle(db)
    .select({ recipient: mailbox.recipient, created: mailbox.created, pdf: sql<number>`attachment is not null` })
    .from(mailbox)
    .where(
      and(
        eq(mailbox.organizationId, organizationId),
        eq(mailbox.workspaceId, workspaceId),
        eq(mailbox.topic, "report-preview"),
        sql`substr(${mailbox.id},1,length(${prefix}))=${prefix}`
      )
    )
    .orderBy(desc(mailbox.created))
    .limit(25)

  return entries.map((row) => ({
    time: row.created,
    action: (row.pdf ? "Test copy with PDF for " : "Test copy for ") + row.recipient
  }))
}

export async function reportJob(w: Organization, row: Row) {
  const version = await hash(
    JSON.stringify([
      row.recipient,
      row.delivery,
      row.period,
      row.sourceReport,
      enabled(w, row.id, "attachPdf"),
      clientCopy(w, row)
    ])
  )

  return { report: row.id, version }
}

export async function reportMail(
  db: D1Database,
  organizationId: string,
  w: Organization,
  row: Row,
  now: Date,
  render?: Render,
  testId?: string
) {
  const emails = reportRecipients(row.recipient)

  if (!emails?.length) {
    throw new Error("A report needs a recipient.")
  }

  const copy = clientCopy(w, row)

  const attachment = enabled(w, row.id, "attachPdf")
    ? await (render ?? (await import("./reportAttachment.server.ts")).renderAttachment)(copy)
    : null

  const content = [copy.body, ...copy.metrics.map((m) => m.label + " " + m.value), copy.next].filter(Boolean).join("\n")

  return emails.map((recipient, index) =>
    capture(db, {
      id: mailPrefix(row.id) + (testId ? "test-" + testId + "-" : "") + index,
      organizationId,
      workspaceId: row.workspaceId,
      recipient,
      created: now.getTime(),
      topic: testId ? "report-preview" : "report",
      subject: copy.title,
      content,
      attachment
    })
  )
}

export async function previewReport(
  request: Request,
  db: D1Database,
  organizationId: string,
  visible: Organization,
  revision: number
) {
  const parsed = z
    .strictObject({
      report: z.string(),
      revision: z.number(),
      recipient: z.string().max(2560),
      pdf: z.boolean(),
      id: z.uuid()
    })
    .safeParse(await request.json().catch(() => null))

  if (!parsed.success) {
    return problem("Check the report and recipients.")
  }

  const data = parsed.data

  if (data.revision !== revision) {
    return problem("The report changed. Reload before creating a test copy.", 409)
  }

  const report = visible.reports.find((r) => r.id === data.report)

  if (
    !report ||
    (!report.snapshot && !captureResults(visible, report.workspaceId, report.period, new Date().toISOString())) ||
    !reportRecipients(data.recipient)?.length
  ) {
    return problem("Choose saved results and at least one recipient.", 422)
  }

  const w = { ...visible, preferences: { ...visible.preferences, ["attachPdf-" + report.id]: data.pdf ? "on" : "off" } }

  const statements = await reportMail(
    db,
    organizationId,
    w,
    { ...report, recipient: data.recipient },
    new Date(),
    undefined,
    data.id
  )

  await db.batch(statements)

  return reply({ copies: statements.length })
}

export async function deliveryHistory(db: D1Database, organizationId: string, report: string) {
  const orm = drizzle(db)

  const jobs = await orm
    .select({
      id: outbox.id,
      state: outbox.state,
      attempts: outbox.attempts,
      created: outbox.created,
      completed: outbox.completed
    })
    .from(outbox)
    .where(
      and(
        eq(outbox.organizationId, organizationId),
        eq(outbox.topic, "report.send"),
        sql`json_extract(${outbox.payload},'$.report')=${report}`
      )
    )
    .orderBy(desc(outbox.created))
    .limit(10)

  const prefix = mailPrefix(report)

  const deliveries = await orm
    .select({ recipient: mailbox.recipient, created: mailbox.created, pdf: sql<number>`attachment is not null` })
    .from(mailbox)
    .where(
      and(
        eq(mailbox.organizationId, organizationId),
        eq(mailbox.topic, "report"),
        sql`substr(${mailbox.id},1,length(${prefix}))=${prefix}`
      )
    )

  return reply({ jobs, deliveries })
}
