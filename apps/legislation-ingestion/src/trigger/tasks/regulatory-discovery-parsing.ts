import type { JsonValue } from "@repo/legislation-core/input"
import { runWithParsedInput } from "@repo/legislation-core/input"
import { task } from "@trigger.dev/sdk"
import pg from "pg"
import { z } from "zod"
import { loadConfig } from "../../config/config.js"
import { AzureBlobArtifactStore } from "../../ingestion/documents/artifact-store.js"
import { completeLegalDiscoveryDispatch } from "../../ingestion/regulations/discovery-dispatch.js"
import { parseLegalDiscoveryArtifact } from "../../ingestion/regulations/discovery-parsing.js"
import { continueRegulatoryDiscoveryStage } from "./regulatory-discovery-continuation.js"

export const regulatoryDiscoveryParsingPayloadSchema = z.strictObject({
  manifestId: z.string().regex(/^[a-f0-9]{64}$/),
  unitKey: z.string().regex(/^[a-f0-9]{64}$/)
})

/** One acquired unit per parser worker. Canonical completion replenishes only the bounded manual controller. */
export const regulatoryDiscoveryParsing = task({
  id: "regulatory-discovery-parsing",
  maxDuration: 900,
  queue: { name: "regulatory-source-parsing", concurrencyLimit: 4 },
  retry: { maxAttempts: 3, minTimeoutInMs: 60_000, maxTimeoutInMs: 600_000, factor: 2, randomize: true },
  run: async (payload: JsonValue | undefined) => continueRegulatoryDiscoveryParsing(payload)
})

export async function continueRegulatoryDiscoveryParsing(value: JsonValue | undefined) {
  const result = await runRegulatoryDiscoveryParsing(value)
  const next = await continueRegulatoryDiscoveryStage("parsing", result.payload, result.controllerScope)

  return { ...result, continuationRunId: next.id }
}

export const runRegulatoryDiscoveryParsing = runWithParsedInput(
  regulatoryDiscoveryParsingPayloadSchema,
  async (payload) => {
    const databaseUrl = new URL(z.url().parse(process.env.DATABASE_URL))

    if (
      !["postgres:", "postgresql:"].includes(databaseUrl.protocol) ||
      databaseUrl.pathname === "/" ||
      databaseUrl.pathname === "/legislation_passage_search"
    ) {
      throw new Error("Regulatory parsing requires a canonical PostgreSQL database")
    }

    const outputRoot = z.string().trim().min(1).parse(process.env.REGULATORY_NORMALIZED_DIRECTORY)
    const config = loadConfig()
    const storageAccount = z.string().trim().min(1).parse(config.azure.storageAccount)
    const sourceStore = new AzureBlobArtifactStore(storageAccount, config.azure.federalSourceContainer)
    const normalizedStore = new AzureBlobArtifactStore(storageAccount, config.azure.normalizedDocumentContainer)

    const pool = new pg.Pool({
      connectionString: databaseUrl.href,
      max: 2,
      connectionTimeoutMillis: 10_000
    })

    try {
      const result = await parseLegalDiscoveryArtifact(
        pool,
        { ...payload, outputRoot },
        { sourceStore, normalizedStore }
      )

      const controllerScope = await completeLegalDiscoveryDispatch(pool, "parsing", payload)

      return { ...result, payload, controllerScope }
    } finally {
      await pool.end()
    }
  }
)
