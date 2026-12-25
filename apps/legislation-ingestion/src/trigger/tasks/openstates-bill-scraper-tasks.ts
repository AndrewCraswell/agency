import { createHash } from "node:crypto"
import { createDatabase } from "@repo/legislation-core/database/database"
import { idempotencyKeys, schedules, task, tasks } from "@trigger.dev/sdk"
import { z } from "zod"
import { loadConfig } from "../../config/config.js"
import { AzureBlobArtifactStore } from "../../ingestion/documents/artifact-store.js"
import { scraperBuildFor, requireScraperActivation } from "../../ingestion/openstates/scraper-activation.js"
import { readScraperBillPlan } from "../../ingestion/openstates/scraper-batches.js"
import { acquireStateBillPlan } from "../../ingestion/openstates/scraper-bill-plan-acquisition.js"
import {
  scraperBillState,
  scraperBillPlanPath,
  scraperBillProfiles,
  type ScraperBillState
} from "../../ingestion/openstates/scraper-bill-profiles.js"
import { billCloudRequest, dispatchCloudScraperAttempt } from "../../ingestion/openstates/scraper-cloud.js"
import { inspectScraperBillCycle } from "../../ingestion/openstates/scraper-cycle.js"
import { executeScraperBillBatch } from "../../ingestion/openstates/scraper-execution.js"
import { scraperQueueFor } from "../../ingestion/openstates/scraper-queue.js"

const stateSchema = scraperBillState
const planPathSchema = scraperBillPlanPath
const digestSchema = z.string().regex(/^[a-f0-9]{64}$/)
const dispatchWidth = 2

export function selectAvailableBillBatches<Batch>(
  state: { available: readonly Batch[]; pending: readonly Batch[] },
  width = dispatchWidth
) {
  const active = state.pending.length - state.available.length

  return state.available.slice(0, Math.max(width - active, 0))
}

export const openStatesBillPlanPayload = z.strictObject({
  state: stateSchema,
  refreshDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional()
})

export const openStatesBillDispatchPayload = z.strictObject({ state: stateSchema, planPath: planPathSchema })
export const openStatesBillCloudPayload = openStatesBillDispatchPayload.extend({ batchId: digestSchema.optional() })

function stateConcurrencyKey(state: ScraperBillState) {
  return `production:openstates-scraper:bills:${state}`
}

export function billBatchConcurrencyKey(state: ScraperBillState, batchId: string) {
  return `${stateConcurrencyKey(state)}:${digestSchema.parse(batchId)}`
}

export function attemptId(state: ScraperBillState, triggerRunId: string, attemptNumber: number) {
  const attempt = z.number().int().positive().parse(attemptNumber)

  return `${state}-bill-${createHash("sha256").update(`${triggerRunId}:${attempt}`).digest("hex").slice(0, 32)}`
}

export function assertBillPlanState(state: ScraperBillState, planPath: string) {
  const path = planPathSchema.parse(planPath)
  const expected = `openstates/scraper-plans/${state}/${scraperBillProfiles[state].session}/`

  if (!path.startsWith(expected)) {
    throw new Error("Frozen bill plan does not match requested state")
  }

  return path
}

/** Manual, unscheduled entry point. Freeze publisher discovery before dispatching any extraction. */
export const openStatesBillScraperPlan = task({
  id: "openstates-bill-scraper-plan",
  maxDuration: 120,
  run: async (raw: z.input<typeof openStatesBillPlanPayload>, { ctx }) => {
    const { state, refreshDate } = openStatesBillPlanPayload.parse(raw)
    requireScraperActivation(state, process.env.OPENSTATES_SCRAPER_ENABLED_STATES)
    const config = loadConfig()

    if (!config.azure.storageAccount) {
      throw new Error("Hosted scraper requires Azure Storage")
    }

    const store = new AzureBlobArtifactStore(config.azure.storageAccount, config.azure.stateSourceContainer)
    const inventory = await acquireStateBillPlan(store, state, { refreshDate })
    const key = await idempotencyKeys.create(`${state}-bills:dispatch:${inventory.inventoryId}`, { scope: "global" })

    const handle = await tasks.trigger(
      "openstates-bill-scraper-dispatch",
      { state, planPath: inventory.planPath },
      { concurrencyKey: stateConcurrencyKey(state), idempotencyKey: key, version: ctx.deployment?.version }
    )

    return { ...inventory, status: "dispatched" as const, dispatchRunId: handle.id }
  }
})

const billScheduleIdentities = {
  "openstates-scraper:bills:ak:34": "ak",
  "openstates-scraper:bills:nc:2025": "nc"
} as const

export const openStatesBillScraperSchedule = schedules.task({
  id: "openstates-bill-scraper-schedule",
  maxDuration: 60,
  run: async (payload) => {
    const state = Object.entries(billScheduleIdentities).find(([id]) => id === payload.externalId)?.[1]

    if (state === undefined) {
      throw new Error("Unexpected Open States bill scraper schedule identity")
    }

    requireScraperActivation(state, process.env.OPENSTATES_SCRAPER_ENABLED_STATES)
    const refreshDate = payload.timestamp.toISOString().slice(0, 10)

    const key = await idempotencyKeys.create(`${state}-bills:plan:${payload.scheduleId}:${refreshDate}`, {
      scope: "global"
    })

    const handle = await tasks.trigger(
      "openstates-bill-scraper-plan",
      { state, refreshDate },
      { concurrencyKey: stateConcurrencyKey(state), idempotencyKey: key }
    )

    return { status: "dispatched" as const, state, refreshDate, planRunId: handle.id }
  }
})

/** Read the canonical receipt ledger and dispatch only its first uncommitted frozen batch. */
export const openStatesBillScraperDispatch = task({
  id: "openstates-bill-scraper-dispatch",
  maxDuration: 60,
  run: async (raw: z.input<typeof openStatesBillDispatchPayload>, { ctx }) => {
    const payload = openStatesBillDispatchPayload.parse(raw)
    requireScraperActivation(payload.state, process.env.OPENSTATES_SCRAPER_ENABLED_STATES)
    assertBillPlanState(payload.state, payload.planPath)
    const config = loadConfig()

    if (!config.azure.storageAccount) {
      throw new Error("Hosted scraper requires Azure Storage")
    }

    const store = new AzureBlobArtifactStore(config.azure.storageAccount, config.azure.stateSourceContainer)
    const { database, pool } = createDatabase({ ...config.database, maxConnections: 1 })
    let state: Awaited<ReturnType<typeof inspectScraperBillCycle>>

    try {
      state = await inspectScraperBillCycle(database, store, payload.planPath)
    } finally {
      await pool.end()
    }

    const selected = selectAvailableBillBatches(state, payload.state === "wa" ? 1 : dispatchWidth)

    if (selected.length === 0) {
      return {
        status: state.promotionComplete ? ("cycle_promoted" as const) : ("awaiting_in_flight_batches" as const),
        inventoryId: state.inventoryId
      }
    }

    const runs = await Promise.all(
      selected.map(async (batch) => {
        const key = await idempotencyKeys.create(`${payload.state}-bills:${state.inventoryId}:${batch.id}`, {
          scope: "global"
        })

        const handle = await tasks.trigger(
          "openstates-bill-scraper-cloud",
          { ...payload, batchId: batch.id },
          {
            concurrencyKey: billBatchConcurrencyKey(payload.state, batch.id),
            idempotencyKey: key,
            version: ctx.deployment?.version
          }
        )

        return { batchId: batch.id, runId: handle.id }
      })
    )

    return { status: "dispatched" as const, inventoryId: state.inventoryId, runs }
  }
})

/** One batch per run; committed promotion receipts, not worker exit status, drive continuation. */
export const openStatesBillScraperCloud = task({
  id: "openstates-bill-scraper-cloud",
  maxDuration: 3_600,
  queue: { name: "openstates-scraper-orchestration", concurrencyLimit: 3 },
  run: async (raw: z.input<typeof openStatesBillCloudPayload>, { ctx }) => {
    const payload = openStatesBillCloudPayload.parse(raw)
    requireScraperActivation(payload.state, process.env.OPENSTATES_SCRAPER_ENABLED_STATES)
    assertBillPlanState(payload.state, payload.planPath)
    const config = loadConfig()

    if (!config.azure.storageAccount) {
      throw new Error("Hosted scraper requires Azure Storage")
    }

    const storageAccount = config.azure.storageAccount
    const storageQueue = scraperQueueFor(payload.state)
    const store = new AzureBlobArtifactStore(storageAccount, config.azure.stateSourceContainer)
    const { database, pool } = createDatabase({ ...config.database, maxConnections: 2 })
    let result: Awaited<ReturnType<typeof executeScraperBillBatch>> | undefined
    let inventoryId: string

    try {
      const plan = await readScraperBillPlan(store, payload.planPath)

      if (plan.jurisdiction !== payload.state) {
        throw new Error("Frozen bill plan state changed after admission")
      }

      inventoryId = plan.inventoryId
      const before = await inspectScraperBillCycle(database, store, payload.planPath)
      const requested = payload.batchId && before.pending.some((batch) => batch.id === payload.batchId)
      const selected = requested ? payload.batchId : before.pending[0]?.id

      if (!selected) {
        if (before.promotionComplete) {
          return await dispatchStateContent(
            payload.state,
            plan.session,
            inventoryId,
            payload.planPath,
            before.promotedBatches,
            ctx.deployment?.version
          )
        }

        return {
          status: "awaiting_in_flight_batches" as const,
          inventoryId,
          completed: before.promotedBatches,
          pending: before.pending.length
        }
      }

      const runId = attemptId(payload.state, ctx.run.id, ctx.attempt.number)
      result = await executeScraperBillBatch(database, {
        store,
        planPath: payload.planPath,
        batchId: selected,
        runId,
        approvedBuildInputsSha256: scraperBuildFor(payload.state),
        extractAndArchive: async (request) => {
          const paths = await dispatchCloudScraperAttempt({
            store,
            runId: request.runId,
            request: billCloudRequest(payload.state, [...request.billIds]),
            storageAccount,
            queueName: storageQueue,
            maxWaitSeconds: 1_800
          })

          return { manifestPath: paths.manifestPath }
        }
      })
      const after = await inspectScraperBillCycle(database, store, payload.planPath)

      if (!after.promotionComplete) {
        return await refillBillScraper(payload, inventoryId, after.promotedBatches, result, ctx.deployment?.version)
      }
    } finally {
      await pool.end()
    }

    const plan = await readScraperBillPlan(store, payload.planPath)

    return {
      ...result,
      ...(await dispatchStateContent(
        payload.state,
        plan.session,
        inventoryId,
        payload.planPath,
        undefined,
        ctx.deployment?.version
      )),
      pending: 0
    }
  }
})

async function refillBillScraper(
  payload: z.infer<typeof openStatesBillCloudPayload>,
  inventoryId: string,
  promotedBatches: number,
  result: Awaited<ReturnType<typeof executeScraperBillBatch>>,
  version?: string
) {
  const key = await idempotencyKeys.create(`${payload.state}-bills:${inventoryId}:refill:${promotedBatches}`, {
    scope: "global"
  })

  const refill = await tasks.trigger(
    "openstates-bill-scraper-dispatch",
    { state: payload.state, planPath: payload.planPath },
    { concurrencyKey: stateConcurrencyKey(payload.state), idempotencyKey: key, version }
  )

  return {
    ...result,
    status: "refill_dispatched" as const,
    inventoryId,
    refillRunId: refill.id
  }
}

async function dispatchStateContent(
  state: ScraperBillState,
  session: string,
  inventoryId: string,
  planPath: string,
  completed?: number,
  version?: string
) {
  const key = await idempotencyKeys.create(`${state}-bills:people:${inventoryId}`, { scope: "global" })

  const handle = await tasks.trigger(
    "openstates-scraper-person-reconcile",
    { state, session, inventoryId, planPath },
    { concurrencyKey: stateConcurrencyKey(state), idempotencyKey: key, version }
  )

  return {
    status: "cycle_promoted" as const,
    inventoryId,
    ...(completed !== undefined && { completed }),
    reconciliationRunId: handle.id
  }
}
