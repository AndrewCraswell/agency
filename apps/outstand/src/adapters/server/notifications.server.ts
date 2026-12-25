import { z } from "zod"
import { reportDue, scheduledDigests } from "../../application/recipients.ts"
import { commitFor } from "../../application/resourceChanges.ts"
import type { Organization } from "../../domain/model.ts"
import { capture, organizationRecipient } from "./mailbox.server.ts"
import { organizationRepository } from "./organizationRepository.server.ts"
import { enqueue } from "./outbox.server.ts"
import { reportMail, reportJob } from "./reportMail.server.ts"
import { resourceStatements } from "./transactions.server.ts"

export async function planMessages(db: D1Database, organizationId: string, w: Organization, now: Date) {
  const jobs = await Promise.all(
    w.reports
      .filter((row) => reportDue(w, row, now))
      .map(async (row) => {
        const payload = await reportJob(w, row)

        return enqueue(
          db,
          organizationId,
          "report.send",
          payload,
          "report-" + row.id + "-" + payload.version,
          now.getTime()
        )
      })
  )

  const digests = scheduledDigests(w, now)

  if (digests.length) {
    const recipient = await organizationRecipient(db, organizationId)

    if (recipient) {
      for (const digest of digests) {
        jobs.push(capture(db, { ...digest, organizationId, recipient, topic: "digest", created: now.getTime() }))
      }
    }
  }

  return jobs
}

export async function reportMessage(
  db: D1Database,
  organizationId: string,
  payload: string,
  now: Date,
  render?: Parameters<typeof reportMail>[5]
) {
  const { report, version } = z.object({ report: z.string(), version: z.string() }).parse(JSON.parse(payload))
  const state = await organizationRepository(db, organizationId).open("", false)
  const next = structuredClone(state.document)
  const row = next.reports.find((r) => r.id === report)

  if (!row || !reportDue(next, row, now) || (await reportJob(next, row)).version !== version) {
    return []
  }

  const receipts = await reportMail(db, organizationId, next, row, now, render)
  row.sentAt = now.toISOString().slice(0, 10)
  const batch = commitFor(state, next)
  batch.checks.push(
    ...["reviewDelivery", "attachPdf", "repeat"].map((key) => ({
      kind: "preferences" as const,
      id: key + "-" + (key === "repeat" ? row.sourceReport : report)
    }))
  )

  return [...resourceStatements(db, organizationId, batch), ...receipts]
}
