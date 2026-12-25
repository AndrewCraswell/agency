import type { JsonValue } from "@repo/legislation-core/input"
import { runWithParsedInput } from "@repo/legislation-core/input"
import { task } from "@trigger.dev/sdk"
import pg from "pg"
import { z } from "zod"
import { loadConfig } from "../../config/config.js"
import { AzureBlobArtifactStore } from "../../ingestion/documents/artifact-store.js"
import { acquireLegalDiscoveryArtifact } from "../../ingestion/regulations/discovery-acquisition.js"
import { completeLegalDiscoveryDispatch } from "../../ingestion/regulations/discovery-dispatch.js"
import { continueRegulatoryDiscoveryStage } from "./regulatory-discovery-continuation.js"

export const regulatoryDiscoveryAcquisitionPayloadSchema = z.strictObject({
  manifestId: z.string().regex(/^[a-f0-9]{64}$/),
  unitKey: z.string().regex(/^[a-f0-9]{64}$/)
})

/** One current source unit per worker. Canonical completion replenishes only the bounded manual controller. */
export const regulatoryDiscoveryAcquisition = task({
  id: "regulatory-discovery-acquisition",
  maxDuration: 600,
  queue: { name: "regulatory-source-acquisition", concurrencyLimit: 4 },
  retry: { maxAttempts: 4, minTimeoutInMs: 60_000, maxTimeoutInMs: 600_000, factor: 2, randomize: true },
  run: async (payload: JsonValue | undefined) => continueRegulatoryDiscoveryAcquisition(payload)
})

export async function continueRegulatoryDiscoveryAcquisition(value: JsonValue | undefined) {
  const result = await runRegulatoryDiscoveryAcquisition(value)
  const next = await continueRegulatoryDiscoveryStage("acquisition", result.payload, result.controllerScope)

  return { ...result, continuationRunId: next.id }
}

export const runRegulatoryDiscoveryAcquisition = runWithParsedInput(
  regulatoryDiscoveryAcquisitionPayloadSchema,
  async (payload) => {
    const databaseUrl = new URL(z.url().parse(process.env.DATABASE_URL))

    if (
      !["postgres:", "postgresql:"].includes(databaseUrl.protocol) ||
      databaseUrl.pathname === "/" ||
      databaseUrl.pathname === "/legislation_passage_search"
    ) {
      throw new Error("Regulatory acquisition requires a canonical PostgreSQL database")
    }

    const artifactDirectory = z.string().trim().min(1).parse(process.env.REGULATORY_ARTIFACT_DIRECTORY)
    const config = loadConfig()
    const storageAccount = z.string().trim().min(1).parse(config.azure.storageAccount)
    const sourceStore = new AzureBlobArtifactStore(storageAccount, config.azure.federalSourceContainer)

    const pool = new pg.Pool({
      connectionString: databaseUrl.href,
      max: 2,
      connectionTimeoutMillis: 10_000
    })

    try {
      const result = await acquireLegalDiscoveryArtifact(pool, { ...payload, artifactDirectory }, { sourceStore })
      const controllerScope = await completeLegalDiscoveryDispatch(pool, "acquisition", payload)

      return { ...result, payload, controllerScope }
    } finally {
      await pool.end()
    }
  }
)
