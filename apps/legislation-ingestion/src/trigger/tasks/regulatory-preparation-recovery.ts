import type { JsonValue } from "@repo/legislation-core/input"
import { runWithParsedInput } from "@repo/legislation-core/input"
import { isDataObject } from "@repo/legislation-core/input"
import { idempotencyKeys, runs, task, tasks } from "@trigger.dev/sdk"
import { isNumber } from "es-toolkit"
import pg from "pg"
import { z } from "zod"
import { legalDiscoveryRunStatusSchema as triggerRunStatusSchema } from "../../ingestion/regulations/discovery-recovery.js"
import {
  preparationRunRecoverySchema,
  recoverLegalPreparationRunPage
} from "../../ingestion/regulations/preparation-run-recovery.js"

function httpStatus(cause: unknown) {
  if (!isDataObject(cause) || !("status" in cause)) {
    return undefined
  }

  return isNumber(cause.status) ? cause.status : undefined
}

export const regulatoryPreparationRecovery = task({
  id: "regulatory-preparation-recovery",
  maxDuration: 300,
  queue: { name: "regulatory-preparation-dispatch", concurrencyLimit: 1 },
  retry: { maxAttempts: 3, minTimeoutInMs: 125_000, maxTimeoutInMs: 180_000, factor: 1.5, randomize: true },
  run: async (payload: JsonValue | undefined) => runRegulatoryPreparationRecovery(payload)
})

export const runRegulatoryPreparationRecovery = runWithParsedInput(preparationRunRecoverySchema, async (input) => {
  const databaseUrl = new URL(z.url().parse(process.env.DATABASE_URL))

  if (
    !["postgres:", "postgresql:"].includes(databaseUrl.protocol) ||
    databaseUrl.pathname === "/" ||
    databaseUrl.pathname === "/legislation_passage_search"
  ) {
    throw new Error("Regulatory preparation recovery requires a canonical PostgreSQL database")
  }

  const pool = new pg.Pool({
    connectionString: databaseUrl.href,
    max: 2,
    connectionTimeoutMillis: 10_000
  })

  try {
    return await recoverLegalPreparationRunPage(
      pool,
      input,
      async (runId) => {
        try {
          const remote = await runs.retrieve(runId)

          return { status: triggerRunStatusSchema.parse(remote.status) }
        } catch (error) {
          if (httpStatus(error) === 404) {
            return { status: "MISSING" }
          }

          throw error
        }
      },
      async (payload, options) =>
        tasks.trigger("regulatory-passage-preparation", payload, {
          ...options,
          idempotencyKey: await idempotencyKeys.create(options.idempotencyKey, { scope: "global" })
        })
    )
  } finally {
    await pool.end()
  }
})
