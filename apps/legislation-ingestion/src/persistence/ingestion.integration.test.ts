import { readFile } from "node:fs/promises"
import { dirname } from "node:path"
import { fileURLToPath } from "node:url"
import * as schema from "@repo/legislation-core/database/schema/schema"
import { organizationId } from "@repo/legislation-core/domain/identifiers"
import type { CanonicalBillAggregate } from "@repo/legislation-core/domain/model"
import { embeddingRouteFor } from "@repo/legislation-core/embeddings/embedding-routing"
import { requestUrl } from "@repo/legislation-core/input"
import type { JsonFields } from "@repo/legislation-core/input"
import { and, asc, eq, inArray } from "drizzle-orm"
import { drizzle } from "drizzle-orm/node-postgres"
import { migrate } from "drizzle-orm/node-postgres/migrator"
import pg from "pg"
import { afterAll, beforeAll, describe, expect, it, vi } from "vite-plus/test"
import { z } from "zod"
import {
  applyCanonicalFoundationRecord,
  auditCanonicalFoundation,
  canonicalFoundationCheckpointSource,
  importCanonicalFoundationRecords
} from "../ingestion/canonical-foundation.js"
import {
  applyCanonicalCivicFoundationRecord,
  auditCanonicalCivicFoundation,
  canonicalCivicFoundationCheckpointSource,
  importCanonicalCivicFoundationRecords
} from "../ingestion/civic-foundation.js"
import { CongressRequestBudgetExhaustedError } from "../ingestion/congress/request-budget.js"
import { synchronizeCongress } from "../ingestion/congress/sync.js"
import { ArtifactNotFoundError, type ArtifactStore } from "../ingestion/documents/artifact-store.js"
import {
  nextDocumentBackfillAttempt,
  prepareDocumentRemediation,
  processPendingDocuments,
  requeueInterruptedDocuments
} from "../ingestion/documents/jobs.js"
import { processOcrRequiredDocuments, recoverOwnedOcrDocuments } from "../ingestion/documents/ocr-jobs.js"
import {
  markDocumentProcessingFailure,
  persistOcrDocument,
  persistProcessedDocument
} from "../ingestion/documents/process.js"
import { processPendingSupportingMaterials } from "../ingestion/documents/supporting-material-jobs.js"
import { embedBills, embedDocumentSections, embedSupportingMaterialSections } from "../ingestion/embeddings/jobs.js"
import { GovInfoClient } from "../ingestion/govinfo/client.js"
import { importGovInfoPackages } from "../ingestion/govinfo/import.js"
import { RetryingHttpClient } from "../ingestion/http-client.js"
import { recoverRetriedIngestionJob, runIngestionJob } from "../ingestion/job.js"
import { importOpenStatesRecords } from "../ingestion/openstates/import.js"
import { openStatesBillSchema } from "../ingestion/openstates/normalize.js"
import { withIngestionRun } from "../ingestion/run-context.js"
import { validateCorpus } from "../validation/corpus.js"
import { upsertBillAggregate, upsertBillAggregates } from "./bill-aggregates.js"
import { linkEventOutcome } from "./event-outcomes.js"
import { reconcileEventSnapshotRelationships, upsertEventSnapshots, type EventSnapshot } from "./events.js"

const databaseUrl = process.env.LEGISLATION_INGESTION_TEST_DATABASE_URL
const describePostgres = databaseUrl === undefined ? describe.skip : describe

const migrationsFolder = dirname(
  fileURLToPath(import.meta.resolve("@repo/legislation-core/database/migrations/0000_melted_captain_america.sql"))
)

const contentHash = "a".repeat(64)

if (databaseUrl !== undefined && new URL(databaseUrl).pathname !== "/legislation_ingestion_test") {
  throw new Error("LEGISLATION_INGESTION_TEST_DATABASE_URL must target the legislation_ingestion_test database")
}

describePostgres("legislation PostgreSQL ingestion", { concurrent: false }, () => {
  const pool = new pg.Pool({ connectionString: databaseUrl, max: 2 })
  const database = drizzle(pool, { schema })

  async function seedBillPrerequisites() {
    await database
      .insert(schema.jurisdictions)
      .values([
        {
          classification: "state",
          countryCode: "US",
          id: "jurisdiction:wa",
          name: "Washington",
          subdivisionCode: "WA"
        },
        { classification: "country", countryCode: "US", id: "jurisdiction:us", name: "United States" }
      ])
      .onConflictDoNothing()
    await database
      .insert(schema.legislativeSessions)
      .values([
        {
          id: "session:wa:2025-2026",
          identifier: "2025-2026",
          jurisdictionId: "jurisdiction:wa",
          name: "2025-2026 Regular Session"
        },
        { id: "session:us:119", identifier: "119", jurisdictionId: "jurisdiction:us", name: "119th Congress" }
      ])
      .onConflictDoNothing()
    await database
      .insert(schema.bills)
      .values([
        {
          id: "bill:wa:2025-2026:sb:5678",
          identifier: "SB 5678",
          jurisdictionId: "jurisdiction:wa",
          sessionId: "session:wa:2025-2026",
          sourceUrl: "https://example.test/sb-5678",
          title: "A companion act relating to legislative data"
        },
        {
          id: "bill:us:119:hr:1234",
          identifier: "HR 1234",
          jurisdictionId: "jurisdiction:us",
          sessionId: "session:us:119",
          sourceUrl: "https://www.govinfo.gov/example",
          title: "Federal data access"
        }
      ])
      .onConflictDoNothing()
    await database
      .insert(schema.billDocuments)
      .values({
        billId: "bill:us:119:hr:1234",
        classification: "version",
        id: "bill:us:119:hr:1234:document:introduced",
        sourceUrl: "https://www.govinfo.gov/example.xml",
        title: "Introduced",
        versionCode: "ih"
      })
      .onConflictDoNothing()
  }

  async function seedCaliforniaBill() {
    await database
      .insert(schema.jurisdictions)
      .values({
        classification: "state",
        countryCode: "US",
        id: "jurisdiction:ca",
        name: "California",
        subdivisionCode: "CA"
      })
      .onConflictDoNothing()
    await database
      .insert(schema.legislativeSessions)
      .values({
        id: "session:ca:2025-2026",
        identifier: "2025-2026",
        jurisdictionId: "jurisdiction:ca",
        name: "2025-2026 Regular Session"
      })
      .onConflictDoNothing()
    await database
      .insert(schema.bills)
      .values({
        id: "bill:ca:2025-2026:ab:1",
        identifier: "AB 1",
        jurisdictionId: "jurisdiction:ca",
        sessionId: "session:ca:2025-2026",
        sourceUrl: "https://example.test/ca/ab-1",
        title: "California test bill"
      })
      .onConflictDoNothing()
  }

  beforeAll(async () => {
    await pool.query("drop schema if exists legislation cascade")
    await pool.query("drop schema if exists legislation_migrations cascade")
    await migrate(database, {
      migrationsFolder,
      migrationsSchema: "legislation_migrations",
      migrationsTable: "migrations"
    })
  })

  afterAll(async () => {
    await pool.query("drop schema if exists legislation cascade")
    await pool.query("drop schema if exists legislation_migrations cascade")
    await pool.end()
  })

  it("enforces and checkpoints the fail-closed jurisdiction and session foundation", async () => {
    const jurisdictionId = "jurisdiction:foundation"
    const incompleteSessionId = "session:foundation:2026"
    const lateSessionId = "session:foundation:late"

    const source = {
      isOfficial: true,
      provider: "official-legislature",
      retrievedAt: "2026-08-24T12:00:00.000Z",
      sourceUpdatedAt: null,
      url: "https://legislature.example.test/foundation"
    }

    await database.insert(schema.jurisdictions).values({
      classification: "state",
      countryCode: "US",
      id: jurisdictionId,
      name: "Foundation",
      subdivisionCode: "FD"
    })
    await database.insert(schema.legislativeSessions).values({
      id: incompleteSessionId,
      identifier: "2026",
      jurisdictionId,
      name: "Foundation 2026"
    })

    await expect(
      applyCanonicalFoundationRecord(database, {
        id: "jurisdiction:missing",
        isActive: true,
        kind: "jurisdiction",
        source,
        timezone: "America/Los_Angeles"
      })
    ).rejects.toThrow("unknown jurisdiction")
    await expect(importCanonicalFoundationRecords(database, [], { contentHash: "not-a-hash" })).rejects.toThrow(
      "contentHash"
    )

    const resumableRecords = [
      {
        id: jurisdictionId,
        isActive: true,
        kind: "jurisdiction" as const,
        source,
        timezone: "America/Los_Angeles"
      },
      {
        classification: "regular",
        id: lateSessionId,
        isActive: true,
        kind: "session" as const,
        source
      }
    ]

    const first = await importCanonicalFoundationRecords(database, resumableRecords, { contentHash: "a".repeat(64) })
    expect(first).toMatchObject({
      audit: { complete: false, incompleteSessionIds: [incompleteSessionId] },
      checkpoint: { complete: false, index: 1 },
      counts: { failed: 1, updated: 1 },
      failures: [{ identifier: `session:${lateSessionId}` }]
    })
    await expect(
      database.query.syncCheckpoints.findFirst({
        where: (table, operators) =>
          operators.and(
            operators.eq(table.source, canonicalFoundationCheckpointSource),
            operators.eq(table.stream, "jurisdictions-sessions")
          )
      })
    ).resolves.toMatchObject({ cursor: { complete: false, index: 1 } })

    await database.insert(schema.legislativeSessions).values({
      id: lateSessionId,
      identifier: "late",
      jurisdictionId,
      name: "Foundation late session"
    })
    const resumed = await importCanonicalFoundationRecords(database, resumableRecords, { contentHash: "a".repeat(64) })
    expect(resumed).toMatchObject({
      audit: { complete: false, incompleteSessionIds: [incompleteSessionId] },
      checkpoint: { complete: false, index: 2 },
      counts: { failed: 0, skipped: 1, updated: 1 }
    })

    const completed = await importCanonicalFoundationRecords(
      database,
      [
        resumableRecords[0],
        {
          classification: "regular",
          id: incompleteSessionId,
          isActive: false,
          kind: "session" as const,
          source
        },
        resumableRecords[1]
      ],
      { contentHash: "b".repeat(64) }
    )

    expect(completed).toMatchObject({
      audit: { complete: true, incompleteJurisdictionIds: [], incompleteSessionIds: [] },
      checkpoint: { complete: true, index: 3 },
      counts: { failed: 0, updated: 3 }
    })
    await expect(auditCanonicalFoundation(database)).resolves.toMatchObject({
      complete: true,
      incompleteJurisdictionIds: [],
      incompleteSessionIds: []
    })

    await database.insert(schema.jurisdictions).values({
      classification: "state",
      countryCode: "US",
      id: "jurisdiction:foundation-unrelated",
      name: "Unrelated incomplete foundation",
      subdivisionCode: "FU"
    })
    await expect(
      auditCanonicalFoundation(database, {
        jurisdictionIds: [jurisdictionId],
        sessionIds: [incompleteSessionId, lateSessionId]
      })
    ).resolves.toEqual({ complete: true, incompleteJurisdictionIds: [], incompleteSessionIds: [] })
    await expect(
      auditCanonicalFoundation(database, {
        jurisdictionIds: ["jurisdiction:missing-foundation"],
        sessionIds: ["session:missing-foundation"]
      })
    ).resolves.toEqual({
      complete: false,
      incompleteJurisdictionIds: ["jurisdiction:missing-foundation"],
      incompleteSessionIds: ["session:missing-foundation"]
    })
  })

  it("enforces and checkpoints civic provenance without resolving provider parent IDs", async () => {
    const jurisdictionId = "jurisdiction:civic-foundation"
    const personId = "person:official:civic-foundation"
    const parentOrganizationId = "organization:official:civic-parent"
    const organizationId = "organization:official:civic-child"
    const termId = `${personId}:term:civic-foundation`
    const membershipId = `${organizationId}:membership:civic-foundation`

    const source = {
      isOfficial: true,
      provider: "official-legislature",
      retrievedAt: "2026-08-24T12:00:00.000Z",
      sourceUpdatedAt: null,
      url: "https://legislature.example.test/civic-foundation"
    }

    await database.insert(schema.jurisdictions).values({
      classification: "state",
      countryCode: "US",
      id: jurisdictionId,
      name: "Civic foundation",
      subdivisionCode: "CF"
    })
    await database.insert(schema.people).values({ id: personId, jurisdictionId, name: "Civic Person" })
    await database.insert(schema.organizations).values([
      {
        classification: "legislature",
        id: parentOrganizationId,
        jurisdictionId,
        name: "Civic Legislature",
        sourceId: "legislature"
      },
      {
        classification: "committee",
        id: organizationId,
        jurisdictionId,
        name: "Civic Committee",
        sourceId: "committee"
      }
    ])
    await database.insert(schema.legislativeTerms).values({
      chamber: "lower",
      id: termId,
      jurisdictionId,
      personId
    })
    await database.insert(schema.organizationMemberships).values({
      id: membershipId,
      organizationId,
      personId
    })

    await expect(
      applyCanonicalCivicFoundationRecord(database, {
        id: personId,
        isActive: true,
        jurisdictionId: "jurisdiction:other",
        kind: "person",
        name: "Moved Civic Person",
        source
      })
    ).rejects.toThrow("unknown person")
    await expect(
      database
        .select({ jurisdictionId: schema.people.jurisdictionId, name: schema.people.name })
        .from(schema.people)
        .where(eq(schema.people.id, personId))
    ).resolves.toEqual([{ jurisdictionId, name: "Civic Person" }])

    await expect(
      applyCanonicalCivicFoundationRecord(database, {
        chamber: "lower",
        classification: "committee",
        id: organizationId,
        isActive: true,
        jurisdictionId,
        kind: "organization",
        name: "Civic Committee",
        parentOrganizationId: "ocd-organization/not-a-canonical-id",
        source
      })
    ).rejects.toThrow("not authoritative")

    const result = await importCanonicalCivicFoundationRecords(
      database,
      [
        { id: personId, isActive: true, jurisdictionId, kind: "person" as const, name: "Civic Person", source },
        {
          chamber: "legislature" as const,
          classification: "legislature" as const,
          id: parentOrganizationId,
          isActive: true,
          jurisdictionId,
          kind: "organization" as const,
          name: "Civic Legislature",
          parentOrganizationId: null,
          source
        },
        {
          chamber: "lower" as const,
          classification: "committee" as const,
          id: organizationId,
          isActive: true,
          jurisdictionId,
          kind: "organization" as const,
          name: "Civic Committee",
          parentOrganizationId,
          source
        },
        {
          chamber: "lower" as const,
          id: termId,
          isActive: true,
          jurisdictionId,
          kind: "term" as const,
          officeTitle: "Representative",
          organizationId,
          personId,
          source
        },
        {
          id: membershipId,
          isActive: true,
          kind: "membership" as const,
          label: "Committee member",
          organizationId,
          personId,
          role: "member",
          source
        }
      ],
      { contentHash }
    )

    expect(result).toMatchObject({
      audit: {
        complete: true,
        incompleteMembershipIds: [],
        incompleteOrganizationIds: [],
        incompletePersonIds: [],
        incompleteTermIds: []
      },
      checkpoint: { complete: true, index: 5 },
      counts: { failed: 0, updated: 5 }
    })
    await expect(
      database.query.syncCheckpoints.findFirst({
        where: (table, operators) =>
          operators.and(
            operators.eq(table.source, canonicalCivicFoundationCheckpointSource),
            operators.eq(table.stream, "people-organizations-terms-memberships")
          )
      })
    ).resolves.toMatchObject({ cursor: { complete: true, index: 5 } })
    await expect(auditCanonicalCivicFoundation(database)).resolves.toMatchObject({ complete: true })
  })

  it("records a budget handoff as deferred without advancing a generic checkpoint or retaining the lease", async () => {
    const retryAt = new Date("2026-08-18T13:00:00.000Z")

    const result = await runIngestionJob(
      database,
      {
        checkpointStream: "congress:bills:current",
        correlationId: "deferred-budget-test",
        operation: "incremental-sync",
        scope: { identity: "congress:bills:current" },
        scopeKey: "bills:current",
        source: "congress"
      },
      async () => {
        throw new CongressRequestBudgetExhaustedError(retryAt, "allocation_exhausted")
      }
    )

    expect(result).toMatchObject({ deferKind: "allocation_exhausted", failures: [], retryAt, status: "deferred" })

    const persisted = await database
      .select({ scope: schema.ingestionRuns.scope, status: schema.ingestionRuns.status })
      .from(schema.ingestionRuns)
      .where(eq(schema.ingestionRuns.id, result.runId))

    expect(persisted).toEqual([
      {
        scope: {
          identity: "congress:bills:current",
          deferKind: "allocation_exhausted",
          retryAt: retryAt.toISOString(),
          scopeKey: "bills:current"
        },
        status: "deferred"
      }
    ])
    await expect(
      database.select().from(schema.syncCheckpoints).where(eq(schema.syncCheckpoints.stream, "congress:bills:current"))
    ).resolves.toEqual([])
    await expect(
      database.select().from(schema.ingestionLocks).where(eq(schema.ingestionLocks.scopeKey, "bills:current"))
    ).resolves.toEqual([])
  })

  it.each(["single", "bulk"] as const)("preserves enriched people during %s sparse bill imports", async (writer) => {
    const jurisdiction = {
      id: `jurisdiction:sparse-${writer}`,
      name: "Sparse test",
      classification: "state",
      countryCode: "US"
    }

    const session = {
      id: `session:sparse-${writer}`,
      jurisdictionId: jurisdiction.id,
      identifier: "2026",
      name: "2026"
    }

    const person = {
      id: `person:sparse-${writer}`,
      jurisdictionId: jurisdiction.id,
      name: "Canonical Name",
      givenName: "Canonical",
      familyName: "Name",
      party: "Independent",
      sourceId: "P001",
      isActive: false,
      provenanceComplete: true,
      sourceUrl: "https://api.congress.gov/v3/member/P001",
      sourceProvider: "congress",
      sourceIsOfficial: true,
      sourceRetrievedAt: new Date("2026-09-01"),
      sourceUpdatedAt: new Date("2026-08-31"),
      upstreamIds: { bioguide: "P001" }
    }

    const aggregate = {
      jurisdiction,
      session,
      people: [person],
      bill: {
        id: `bill:sparse-${writer}:2026:hb:1`,
        jurisdictionId: jurisdiction.id,
        sessionId: session.id,
        identifier: "HB 1",
        title: "Sparse sponsor test",
        sourceUrl: "https://example.test/sparse-bill"
      }
    }

    await upsertBillAggregate(database, aggregate)

    const sparse: CanonicalBillAggregate = {
      ...aggregate,
      people: [
        {
          id: person.id,
          name: "Feed Name",
          sourceUrl: null,
          givenName: null,
          isActive: true,
          upstreamIds: { govinfo: "P001" }
        },
        { id: `${person.id}-new`, name: "New Sponsor", upstreamIds: {} }
      ]
    }

    if (writer === "single") {
      await upsertBillAggregate(database, sparse)
    } else {
      await upsertBillAggregates(database, [sparse])
    }

    const [saved] = await database.select().from(schema.people).where(eq(schema.people.id, person.id))
    expect(saved).toMatchObject({ ...person, upstreamIds: { bioguide: "P001", govinfo: "P001" } })
    await expect(
      database
        .select()
        .from(schema.people)
        .where(eq(schema.people.id, `${person.id}-new`))
    ).resolves.toMatchObject([{ name: "New Sponsor" }])
  })

  it("records the original database cause even when lease cleanup fails", async () => {
    const failure = new Error("Failed query: insert secret SQL\nparams: secret-parameter", {
      cause: Object.assign(new Error("person provenance rejected"), {
        code: "23514",
        constraint: "people_provenance_complete_check"
      })
    })

    const cleanup = vi.spyOn(database, "execute").mockRejectedValueOnce(new Error("cleanup connection failed"))

    try {
      await expect(
        runIngestionJob(
          database,
          {
            source: "audit-test",
            operation: "cause-test",
            scopeKey: "cause-test",
            scope: {},
            correlationId: "cause-test",
            workflowExecutionId: "workflow-cause-test"
          },
          async () => {
            throw failure
          }
        )
      ).rejects.toBe(failure)
    } finally {
      cleanup.mockRestore()
    }

    const [run] = await database
      .select()
      .from(schema.ingestionRuns)
      .where(eq(schema.ingestionRuns.correlationId, "cause-test"))

    expect(run).toMatchObject({ status: "failed", workflowExecutionId: "workflow-cause-test" })
    expect(run?.errorSummary).toContain("SQLSTATE 23514")
    expect(run?.errorSummary).not.toMatch(/secret SQL|secret-parameter|cleanup connection/)
    await database.delete(schema.ingestionLocks).where(eq(schema.ingestionLocks.source, "audit-test"))
  })

  it("upserts aggregates idempotently and rolls back a failed child replacement", async () => {
    const billId = "bill:wa:2025-2026:hb:2468"
    const actionId = `${billId}:action:1`

    const aggregate = {
      actions: [{ billId, description: "Introduced", id: actionId, ordinal: 0 }],
      bill: {
        id: billId,
        identifier: "HB 2468",
        jurisdictionId: "jurisdiction:wa",
        sessionId: "session:wa:2025-2026",
        sourceUrl: "https://example.test/hb-2468",
        title: "A stable aggregate"
      },
      jurisdiction: {
        classification: "state",
        countryCode: "US",
        id: "jurisdiction:wa",
        name: "Washington",
        subdivisionCode: "WA"
      },
      session: {
        id: "session:wa:2025-2026",
        identifier: "2025-2026",
        jurisdictionId: "jurisdiction:wa",
        name: "2025-2026 Regular Session"
      }
    }

    await upsertBillAggregate(database, aggregate)
    await upsertBillAggregate(database, aggregate)

    await expect(
      database.select().from(schema.billActions).where(eq(schema.billActions.billId, billId))
    ).resolves.toHaveLength(1)
    await expect(database.query.bills.findFirst({ where: eq(schema.bills.id, billId) })).resolves.toMatchObject({
      title: "A stable aggregate"
    })

    await expect(
      upsertBillAggregate(database, {
        ...aggregate,
        actions: [{ billId, description: "Invalid action", id: actionId, ordinal: -1 }],
        bill: { ...aggregate.bill, title: "This update must roll back" }
      })
    ).rejects.toMatchObject({ cause: { code: "23514", constraint: "bill_actions_ordinal_check" } })
    await expect(database.query.bills.findFirst({ where: eq(schema.bills.id, billId) })).resolves.toMatchObject({
      title: "A stable aggregate"
    })
  })

  it("preserves and advances sponsor observation bounds across aggregate refreshes", async () => {
    const billId = "bill:wa:2025-2026:hb:2469"
    const sponsorId = `${billId}:sponsor:example`

    const aggregate = {
      bill: {
        id: billId,
        identifier: "HB 2469",
        jurisdictionId: "jurisdiction:wa",
        sessionId: "session:wa:2025-2026",
        sourceUrl: "https://example.test/hb-2469",
        title: "An observed sponsor relationship"
      },
      jurisdiction: {
        classification: "state",
        countryCode: "US",
        id: "jurisdiction:wa",
        name: "Washington",
        subdivisionCode: "WA"
      },
      people: [{ id: "person:wa:example", jurisdictionId: "jurisdiction:wa", name: "Representative Example" }],
      session: {
        id: "session:wa:2025-2026",
        identifier: "2025-2026",
        jurisdictionId: "jurisdiction:wa",
        name: "2025-2026 Regular Session"
      },
      sponsors: [
        {
          billId,
          classification: "primary",
          id: sponsorId,
          isPrimary: true,
          name: "Representative Example",
          personId: "person:wa:example"
        }
      ]
    }

    await upsertBillAggregate(database, aggregate)
    const first = await database.query.billSponsors.findFirst({ where: eq(schema.billSponsors.id, sponsorId) })
    await new Promise((resolveDelay) => setTimeout(resolveDelay, 5))
    await upsertBillAggregate(database, aggregate)
    const refreshed = await database.query.billSponsors.findFirst({ where: eq(schema.billSponsors.id, sponsorId) })

    if (
      first === undefined ||
      refreshed === undefined ||
      first.latestObservedAt === null ||
      refreshed.latestObservedAt === null
    ) {
      throw new Error("Expected sponsor observation to persist")
    }

    expect(first.firstObservedAt).toEqual(refreshed.firstObservedAt)
    expect(refreshed.latestObservedAt.getTime()).toBeGreaterThan(first.latestObservedAt.getTime())

    await upsertBillAggregate(database, { ...aggregate, sponsors: [] })
    await expect(
      database.query.billSponsors.findFirst({ where: eq(schema.billSponsors.id, sponsorId) })
    ).resolves.toBeUndefined()
  })

  it("preserves sponsor observation bounds during batch aggregate refreshes", async () => {
    const billId = "bill:wa:2025-2026:hb:2470"
    const sponsorId = `${billId}:sponsor:example`

    const aggregate = {
      bill: {
        id: billId,
        identifier: "HB 2470",
        jurisdictionId: "jurisdiction:wa",
        sessionId: "session:wa:2025-2026",
        sourceUrl: "https://example.test/hb-2470",
        title: "An observed batch sponsor relationship"
      },
      jurisdiction: {
        classification: "state",
        countryCode: "US",
        id: "jurisdiction:wa",
        name: "Washington",
        subdivisionCode: "WA"
      },
      people: [{ id: "person:wa:batch-example", jurisdictionId: "jurisdiction:wa", name: "Representative Batch" }],
      session: {
        id: "session:wa:2025-2026",
        identifier: "2025-2026",
        jurisdictionId: "jurisdiction:wa",
        name: "2025-2026 Regular Session"
      },
      sponsors: [
        {
          billId,
          classification: "primary",
          id: sponsorId,
          isPrimary: true,
          name: "Representative Batch",
          personId: "person:wa:batch-example"
        }
      ]
    }

    await upsertBillAggregates(database, [aggregate])
    const first = await database.query.billSponsors.findFirst({ where: eq(schema.billSponsors.id, sponsorId) })
    await new Promise((resolveDelay) => setTimeout(resolveDelay, 5))
    await upsertBillAggregates(database, [aggregate])
    const refreshed = await database.query.billSponsors.findFirst({ where: eq(schema.billSponsors.id, sponsorId) })

    if (
      first === undefined ||
      refreshed === undefined ||
      first.latestObservedAt === null ||
      refreshed.latestObservedAt === null
    ) {
      throw new Error("Expected batch sponsor observation to persist")
    }

    expect(first.firstObservedAt).toEqual(refreshed.firstObservedAt)
    expect(refreshed.latestObservedAt.getTime()).toBeGreaterThan(first.latestObservedAt.getTime())

    await upsertBillAggregates(database, [{ ...aggregate, sponsors: [] }])
    await expect(
      database.query.billSponsors.findFirst({ where: eq(schema.billSponsors.id, sponsorId) })
    ).resolves.toBeUndefined()
  })

  it("merges federal provenance and preserves GovInfo documents during a Congress.gov update", async () => {
    const billId = "bill:us:119:hr:1234"

    const base = {
      bill: {
        id: billId,
        identifier: "HR 1234",
        jurisdictionId: "jurisdiction:us",
        sessionId: "session:us:119",
        sourceUrl: "https://www.govinfo.gov/example",
        title: "Federal data access",
        upstreamIds: { govinfo: "BILLSTATUS-119hr1234" }
      },
      jurisdiction: { classification: "country", countryCode: "US", id: "jurisdiction:us", name: "United States" },
      session: { id: "session:us:119", identifier: "119", jurisdictionId: "jurisdiction:us", name: "119th Congress" }
    }

    const documentId = `${billId}:document:introduced`

    await upsertBillAggregate(database, {
      ...base,
      documents: [
        {
          document: {
            billId,
            classification: "version",
            id: documentId,
            sourceUrl: "https://www.govinfo.gov/example.xml",
            title: "Introduced",
            versionCode: "ih"
          }
        }
      ]
    })
    await database
      .update(schema.billDocuments)
      .set({
        blobPath: "govinfo/introduced/source.xml",
        contentHash,
        processingAttempts: 1,
        processingStatus: "processed",
        text: "Existing official text"
      })
      .where(eq(schema.billDocuments.id, documentId))
    await database.insert(schema.documentSections).values({
      contentHash,
      documentId,
      id: `${documentId}:section:preserved`,
      ordinal: 0,
      sourceEndOffset: 22,
      sourceStartOffset: 0,
      text: "Existing official text"
    })
    await upsertBillAggregate(database, {
      ...base,
      bill: {
        ...base.bill,
        sourceUrl: "https://api.congress.gov/v3/bill/119/hr/1234",
        title: "Federal data access, updated",
        upstreamIds: { congress: "119-hr-1234" }
      },
      documents: [
        {
          document: {
            billId,
            classification: "version",
            id: documentId,
            sourceUrl: "https://www.govinfo.gov/example.xml",
            title: "Introduced, refreshed metadata",
            versionCode: "ih"
          }
        }
      ]
    })

    await expect(database.query.bills.findFirst({ where: eq(schema.bills.id, billId) })).resolves.toMatchObject({
      title: "Federal data access, updated",
      upstreamIds: { congress: "119-hr-1234", govinfo: "BILLSTATUS-119hr1234" }
    })
    await expect(
      database.query.billDocuments.findFirst({ where: eq(schema.billDocuments.id, documentId) })
    ).resolves.toMatchObject({
      blobPath: "govinfo/introduced/source.xml",
      processingAttempts: 1,
      processingStatus: "processed",
      text: "Existing official text",
      title: "Introduced, refreshed metadata"
    })
    await expect(
      database.select().from(schema.documentSections).where(eq(schema.documentSections.documentId, documentId))
    ).resolves.toHaveLength(1)
  })

  it("does not rewrite unchanged jurisdiction and session parents during bulk upserts", async () => {
    const aggregate = {
      bill: {
        id: "bill:or:2025:hb:9001",
        identifier: "HB 9001",
        jurisdictionId: "jurisdiction:or",
        sessionId: "session:or:2025",
        sourceUrl: "https://example.test/or/hb-9001",
        title: "A stable bulk aggregate"
      },
      jurisdiction: {
        classification: "state",
        countryCode: "US",
        id: "jurisdiction:or",
        name: "Oregon",
        subdivisionCode: "OR"
      },
      session: {
        id: "session:or:2025",
        identifier: "2025",
        jurisdictionId: "jurisdiction:or",
        name: "2025 Regular Session"
      }
    }

    await upsertBillAggregates(database, [aggregate])

    const initialJurisdiction = await database.query.jurisdictions.findFirst({
      where: eq(schema.jurisdictions.id, aggregate.jurisdiction.id)
    })

    const initialSession = await database.query.legislativeSessions.findFirst({
      where: eq(schema.legislativeSessions.id, aggregate.session.id)
    })

    await new Promise((resolveDelay) => setTimeout(resolveDelay, 5))
    await upsertBillAggregates(database, [aggregate])

    const unchangedJurisdiction = await database.query.jurisdictions.findFirst({
      where: eq(schema.jurisdictions.id, aggregate.jurisdiction.id)
    })

    const unchangedSession = await database.query.legislativeSessions.findFirst({
      where: eq(schema.legislativeSessions.id, aggregate.session.id)
    })

    expect(unchangedJurisdiction?.updatedAt).toEqual(initialJurisdiction?.updatedAt)
    expect(unchangedSession?.updatedAt).toEqual(initialSession?.updatedAt)
  })

  it("atomically persists document sections and skips unchanged content", async () => {
    await seedBillPrerequisites()
    const documentId = "bill:us:119:hr:1234:document:introduced"

    const bytes = new TextEncoder().encode(
      "SECTION 1. SHORT TITLE.\nThis Act may be cited.\n\nSEC. 2. DATA.\nData shall be open."
    )

    await expect(persistProcessedDocument(database, { bytes, contentType: "text/plain", documentId })).resolves.toBe(
      "processed"
    )
    await expect(persistProcessedDocument(database, { bytes, contentType: "text/plain", documentId })).resolves.toBe(
      "unchanged"
    )
    await expect(
      database.select().from(schema.documentSections).where(eq(schema.documentSections.documentId, documentId))
    ).resolves.toHaveLength(2)

    const billRoute = embeddingRouteFor("bill")
    const sectionRoute = embeddingRouteFor("document-section")
    const billEmbedding = Array.from({ length: billRoute.dimensions }, () => 0.1)
    const sectionEmbedding = Array.from({ length: sectionRoute.dimensions }, () => 0.1)

    const billEmbeddingClient = {
      embed: async (input: string[]) => ({ embeddings: input.map(() => billEmbedding), model: billRoute.model })
    }

    const sectionEmbeddingClient = {
      embed: async (input: string[]) => ({ embeddings: input.map(() => sectionEmbedding), model: sectionRoute.model })
    }

    await expect(
      embedBills(database, billEmbeddingClient, { billId: "bill:us:119:hr:1234", rolloutId: "test" })
    ).resolves.toEqual({
      complete: true,
      cursor: "",
      embedded: 1,
      scanned: 1,
      skipped: 0
    })
    await expect(
      embedDocumentSections(database, sectionEmbeddingClient, { documentId, rolloutId: "test" })
    ).resolves.toEqual({
      complete: true,
      cursor: "",
      embedded: 2,
      scanned: 2,
      skipped: 0
    })
    await expect(
      embedDocumentSections(database, sectionEmbeddingClient, { documentId, rolloutId: "test" })
    ).resolves.toEqual({
      complete: true,
      cursor: "",
      embedded: 0,
      scanned: 2,
      skipped: 2
    })
  })

  it("paginates a document-scoped embedding refresh without embedding another document", async () => {
    await seedBillPrerequisites()
    const targetDocumentId = "bill:us:119:hr:1234:document:targeted-embedding"
    const unrelatedDocumentId = "bill:us:119:hr:1234:document:unrelated-embedding"
    await database.insert(schema.billDocuments).values([
      {
        billId: "bill:us:119:hr:1234",
        classification: "version",
        id: targetDocumentId,
        sourceUrl: "https://www.govinfo.gov/example-targeted-embedding.xml",
        title: "Targeted embedding"
      },
      {
        billId: "bill:us:119:hr:1234",
        classification: "version",
        id: unrelatedDocumentId,
        sourceUrl: "https://www.govinfo.gov/example-unrelated-embedding.xml",
        title: "Unrelated embedding"
      }
    ])
    await persistProcessedDocument(database, {
      bytes: new TextEncoder().encode("SECTION 1. FIRST.\nFirst text.\n\nSEC. 2. SECOND.\nSecond text."),
      contentType: "text/plain",
      documentId: targetDocumentId
    })
    await persistProcessedDocument(database, {
      bytes: new TextEncoder().encode("SECTION 1. UNRELATED.\nUnrelated text."),
      contentType: "text/plain",
      documentId: unrelatedDocumentId
    })
    const route = embeddingRouteFor("document-section")
    const vector = Array.from({ length: route.dimensions }, () => 0.1)

    const client = {
      embed: async (input: string[]) => ({ embeddings: input.map(() => vector), model: route.model })
    }

    const targetSections = await database
      .select({ id: schema.documentSections.id })
      .from(schema.documentSections)
      .where(eq(schema.documentSections.documentId, targetDocumentId))
      .orderBy(asc(schema.documentSections.id))

    expect(targetSections).toHaveLength(2)

    const initialEmbedding = await embedDocumentSections(database, client, {
      documentId: targetDocumentId,
      limit: 2,
      rolloutId: "targeted-test"
    })

    expect(initialEmbedding).toMatchObject({ complete: true, cursor: "", embedded: 2, scanned: 2 })

    const nonDocumentEmbeddingsBefore = await Promise.all([
      database.select().from(schema.billEmbeddings).orderBy(asc(schema.billEmbeddings.billId)),
      database.select().from(schema.amendmentEmbeddings).orderBy(asc(schema.amendmentEmbeddings.amendmentId)),
      database
        .select()
        .from(schema.supportingMaterialSectionEmbeddings)
        .orderBy(asc(schema.supportingMaterialSectionEmbeddings.sectionId))
    ])

    await expect(
      persistProcessedDocument(
        database,
        {
          bytes: new TextEncoder().encode(
            "SECTION 1. FIRST REPLACED.\nReplacement first text.\n\nSEC. 2. SECOND REPLACED.\nReplacement second text."
          ),
          contentType: "text/plain",
          documentId: targetDocumentId
        },
        { skipUnchangedCheck: true }
      )
    ).resolves.toBe("processed")
    await expect(
      database
        .select({ sectionId: schema.documentSectionEmbeddings.sectionId })
        .from(schema.documentSectionEmbeddings)
        .where(
          inArray(
            schema.documentSectionEmbeddings.sectionId,
            targetSections.map((section) => section.id)
          )
        )
    ).resolves.toEqual([])

    const replacementSections = await database
      .select({ id: schema.documentSections.id })
      .from(schema.documentSections)
      .where(eq(schema.documentSections.documentId, targetDocumentId))
      .orderBy(asc(schema.documentSections.id))

    expect(replacementSections).toHaveLength(2)
    expect(replacementSections.map((section) => section.id)).not.toEqual(targetSections.map((section) => section.id))

    const first = await embedDocumentSections(database, client, {
      documentId: targetDocumentId,
      limit: 1,
      rolloutId: "targeted-test",
      scanLimit: 2
    })

    expect(first).toMatchObject({ complete: false, cursor: replacementSections[0]?.id, embedded: 1, scanned: 1 })

    const second = await embedDocumentSections(database, client, {
      afterId: first.cursor,
      documentId: targetDocumentId,
      limit: 1,
      rolloutId: "targeted-test",
      scanLimit: 2
    })

    expect(second).toMatchObject({ complete: true, cursor: "", embedded: 1, scanned: 1 })

    const embeddedSections = await database
      .select({
        documentClassification: schema.documentSectionEmbeddings.documentClassification,
        documentId: schema.documentSections.documentId,
        sectionId: schema.documentSectionEmbeddings.sectionId
      })
      .from(schema.documentSectionEmbeddings)
      .innerJoin(schema.documentSections, eq(schema.documentSections.id, schema.documentSectionEmbeddings.sectionId))
      .where(eq(schema.documentSections.documentId, targetDocumentId))

    const unrelatedEmbeddings = await database
      .select({ sectionId: schema.documentSectionEmbeddings.sectionId })
      .from(schema.documentSectionEmbeddings)
      .innerJoin(schema.documentSections, eq(schema.documentSections.id, schema.documentSectionEmbeddings.sectionId))
      .where(eq(schema.documentSections.documentId, unrelatedDocumentId))

    expect(embeddedSections.map((section) => section.sectionId).sort()).toEqual(
      replacementSections.map((section) => section.id).sort()
    )
    expect(embeddedSections.every((section) => section.documentClassification === "version")).toBe(true)
    expect(unrelatedEmbeddings).toEqual([])
    await expect(
      Promise.all([
        database.select().from(schema.billEmbeddings).orderBy(asc(schema.billEmbeddings.billId)),
        database.select().from(schema.amendmentEmbeddings).orderBy(asc(schema.amendmentEmbeddings.amendmentId)),
        database
          .select()
          .from(schema.supportingMaterialSectionEmbeddings)
          .orderBy(asc(schema.supportingMaterialSectionEmbeddings.sectionId))
      ])
    ).resolves.toEqual(nonDocumentEmbeddingsBefore)
  })

  it("persists only source-backed OCR status and page ranges", async () => {
    await seedBillPrerequisites()
    const documentId = "bill:us:119:hr:1234:document:ocr-page-mapping"

    const sourceText =
      "  SECTION 1. CAFE\u0301.  \r\n First  page text. \r\n\r\n SECTION 2. DATA.\r\n Second\tpage text.  "

    const secondPageStart = sourceText.indexOf("SECTION 2")
    await database.insert(schema.billDocuments).values({
      billId: "bill:us:119:hr:1234",
      classification: "version",
      id: documentId,
      sourceUrl: "https://example.test/ocr-page-mapping.pdf",
      title: "OCR page mapping"
    })

    await persistOcrDocument(database, {
      blobPath: "documents/ocr-page-mapping.pdf",
      contentType: "application/pdf",
      documentId,
      pageCount: 2,
      pages: [
        { endOffset: secondPageStart, pageNumber: 1, startOffset: 0 },
        { endOffset: sourceText.length, pageNumber: 2, startOffset: secondPageStart }
      ],
      provider: "azure-document-intelligence",
      sourceBytes: new Uint8Array([0x25, 0x50, 0x44, 0x46]),
      text: sourceText
    })

    await expect(
      database.query.billDocuments.findFirst({ where: eq(schema.billDocuments.id, documentId) })
    ).resolves.toMatchObject({
      ocrPageCount: 2,
      ocrProvider: "azure-document-intelligence",
      ocrStatus: "processed",
      processingStatus: "processed"
    })
    await expect(
      database
        .select({ pageEnd: schema.documentSections.pageEnd, pageStart: schema.documentSections.pageStart })
        .from(schema.documentSections)
        .where(eq(schema.documentSections.documentId, documentId))
        .orderBy(schema.documentSections.ordinal)
    ).resolves.toEqual([
      { pageEnd: 1, pageStart: 1 },
      { pageEnd: 2, pageStart: 2 }
    ])
    await expect(
      database.insert(schema.documentSections).values({
        contentHash,
        documentId,
        id: `${documentId}:invalid-page-range`,
        ordinal: 9,
        pageStart: 1,
        sourceEndOffset: 1,
        sourceStartOffset: 0,
        text: "x"
      })
    ).rejects.toMatchObject({
      cause: expect.objectContaining({ code: "23514", constraint: "document_sections_page_range_check" })
    })
  })

  it("clears successful OCR metadata across every non-processed lifecycle state", async () => {
    await seedBillPrerequisites()
    const documentId = "bill:us:119:hr:1234:document:ocr-lifecycle"
    await database.insert(schema.billDocuments).values({
      billId: "bill:us:119:hr:1234",
      classification: "version",
      id: documentId,
      sourceUrl: "https://example.test/ocr-lifecycle.pdf",
      title: "OCR lifecycle"
    })
    await expect(
      database
        .update(schema.billDocuments)
        .set({ ocrProvider: "azure-document-intelligence" })
        .where(eq(schema.billDocuments.id, documentId))
    ).rejects.toMatchObject({
      cause: expect.objectContaining({ code: "23514", constraint: "bill_documents_ocr_metadata_status_check" })
    })
    await persistOcrDocument(database, {
      blobPath: "documents/ocr-lifecycle.pdf",
      contentType: "application/pdf",
      documentId,
      pageCount: 1,
      pages: [{ endOffset: 34, pageNumber: 1, startOffset: 0 }],
      provider: "azure-document-intelligence",
      sourceBytes: new Uint8Array([0x25, 0x50, 0x44, 0x46]),
      text: "SECTION 1. TITLE.\nRecognized text."
    })

    const expectCleared = async (ocrStatus: string | null) => {
      await expect(
        database.query.billDocuments.findFirst({ where: eq(schema.billDocuments.id, documentId) })
      ).resolves.toMatchObject({
        ocrCompletedAt: null,
        ocrPageCount: null,
        ocrProvider: null,
        ocrStatus
      })
    }

    await markDocumentProcessingFailure(database, documentId, {
      category: "download-transient",
      processingError: "publisher unavailable",
      status: "failed"
    })
    // A generic publisher/download failure is not an OCR failure.
    await expectCleared(null)

    await markDocumentProcessingFailure(database, documentId, {
      category: "ocr-required",
      processingError: "requires OCR",
      status: "unsupported"
    })
    await expectCleared("pending")

    await markDocumentProcessingFailure(database, documentId, {
      category: "unsupported-format",
      processingError: "format cannot be read",
      status: "unsupported"
    })
    await expectCleared("unsupported")

    await database
      .update(schema.billDocuments)
      .set({
        ocrStatus: "processing",
        processingError: "ocr-owner:interrupted-worker",
        processingErrorCategory: "ocr-required",
        processingStatus: "processing"
      })
      .where(eq(schema.billDocuments.id, documentId))
    await expect(recoverOwnedOcrDocuments(database, "interrupted-worker")).resolves.toBe(1)
    await expectCleared("pending")

    await database
      .update(schema.billDocuments)
      .set({
        blobPath: "documents/missing-ocr-artifact.pdf",
        ocrCompletedAt: new Date(),
        ocrPageCount: 1,
        ocrProvider: "azure-document-intelligence",
        ocrStatus: "processed",
        processingErrorCategory: "ocr-required",
        processingStatus: "unsupported"
      })
      .where(eq(schema.billDocuments.id, documentId))
    await expect(
      processOcrRequiredDocuments(database, {
        artifactStore: {
          exists: async () => true,
          put: async () => true,
          read: async (path) => {
            throw new ArtifactNotFoundError(path)
          }
        },
        documentId,
        maximumAttempts: 5,
        ocr: { recognize: async () => ({ provider: "azure-document-intelligence", text: "unreachable" }) }
      })
    ).resolves.toMatchObject({ rerouted: 1 })
    await expectCleared("pending")

    await database
      .update(schema.billDocuments)
      .set({
        blobPath: "documents/ocr-execution-failure.pdf",
        processingAttempts: 0,
        processingErrorCategory: "ocr-required",
        processingStatus: "unsupported"
      })
      .where(eq(schema.billDocuments.id, documentId))
    const ocrClaimed = Promise.withResolvers<void>()
    const allowOcrFailure = Promise.withResolvers<void>()

    const ocrProcessing = processOcrRequiredDocuments(database, {
      artifactStore: {
        exists: async () => true,
        put: async () => true,
        read: async () => new Uint8Array([0x25, 0x50, 0x44, 0x46])
      },
      documentId,
      maximumAttempts: 5,
      ocr: {
        recognize: async () => {
          ocrClaimed.resolve()
          await allowOcrFailure.promise
          throw new Error("OCR service unavailable")
        }
      }
    })

    await ocrClaimed.promise
    await expect(
      database.query.billDocuments.findFirst({ where: eq(schema.billDocuments.id, documentId) })
    ).resolves.toMatchObject({ ocrStatus: "processing", processingStatus: "processing" })
    allowOcrFailure.resolve()
    await expect(ocrProcessing).resolves.toMatchObject({ claimed: 1, failed: 1 })
    await expectCleared("failed")
  })

  it("downloads, stores, and processes a pending document through the worker", async () => {
    await seedBillPrerequisites()
    const documentId = "bill:us:119:hr:1234:document:worker-test"
    await database.insert(schema.billDocuments).values({
      billId: "bill:us:119:hr:1234",
      classification: "analysis",
      id: documentId,
      sourceUrl: "https://example.test/worker-test.txt",
      title: "Worker test document"
    })
    const artifacts = new Map<string, Uint8Array>()

    const artifactStore: ArtifactStore = {
      exists: async (path) => artifacts.has(path),
      put: async (path, bytes) => {
        const created = !artifacts.has(path)
        artifacts.set(path, bytes)

        return created
      },
      read: async (path) => artifacts.get(path) ?? new Uint8Array()
    }

    const text = "SECTION 1. WORKER PATH.\nThe complete document worker is exercised."

    const fetchDocument: typeof fetch = async () => {
      const response = new Response(text, { headers: { "content-type": "text/plain; charset=utf-8" } })
      Object.defineProperty(response, "url", { value: "https://example.test/worker-test.txt" })

      return response
    }

    const result = await processPendingDocuments(database, {
      artifactStore,
      concurrency: 1,
      documentId,
      fetch: fetchDocument,
      maximumAttempts: 4
    })

    expect(result).toMatchObject({ counts: { failed: 0, processed: 1, read: 1 } })
    expect(artifacts.size).toBe(1)
    await expect(
      database.query.billDocuments.findFirst({ where: eq(schema.billDocuments.id, documentId) })
    ).resolves.toMatchObject({ blobPath: expect.any(String), processingStatus: "processed" })
    await expect(
      database.select().from(schema.documentSections).where(eq(schema.documentSections.documentId, documentId))
    ).resolves.toHaveLength(1)

    const failedReplacement = await processPendingDocuments(database, {
      artifactStore,
      concurrency: 1,
      documentId,
      fetch: async () => {
        const response = new Response(new Uint8Array([0, 1, 2, 3]), {
          headers: { "content-type": "application/octet-stream" }
        })

        Object.defineProperty(response, "url", { value: "https://example.test/worker-test.txt" })

        return response
      },
      force: true,
      maximumAttempts: 4
    })

    expect(failedReplacement).toMatchObject({ counts: { failed: 1, unsupported: 1 } })
    await expect(
      database.select().from(schema.documentSections).where(eq(schema.documentSections.documentId, documentId))
    ).resolves.toHaveLength(1)

    const targetedRetry = await processPendingDocuments(database, {
      artifactStore,
      concurrency: 1,
      documentId,
      fetch: async () => {
        const response = new Response("SECTION 1. RETRIED PATH.\nThe targeted retry replaced the text safely.", {
          headers: { "content-type": "text/plain" }
        })

        Object.defineProperty(response, "url", { value: "https://example.test/worker-test.txt" })

        return response
      },
      force: true,
      maximumAttempts: 4
    })

    expect(targetedRetry).toMatchObject({ counts: { failed: 0, processed: 1 } })
    await expect(
      database
        .select({ text: schema.documentSections.text })
        .from(schema.documentSections)
        .where(eq(schema.documentSections.documentId, documentId))
    ).resolves.toEqual([expect.objectContaining({ text: expect.stringContaining("targeted retry") })])
  })

  it("keeps OCR unknown while a generic source extraction claim is running", async () => {
    await seedBillPrerequisites()
    const documentId = "bill:us:119:hr:1234:document:generic-claim-ocr-unknown"
    await database.insert(schema.billDocuments).values({
      billId: "bill:us:119:hr:1234",
      classification: "analysis",
      id: documentId,
      sourceUrl: "https://example.test/generic-claim-ocr-unknown.txt",
      title: "Generic claim OCR unknown"
    })
    const artifacts = new Map<string, Uint8Array>()
    const extractionClaimed = Promise.withResolvers<void>()
    const allowExtraction = Promise.withResolvers<void>()

    const processing = processPendingDocuments(database, {
      artifactStore: {
        exists: async (path) => artifacts.has(path),
        put: async (path, bytes) => {
          const created = !artifacts.has(path)
          artifacts.set(path, bytes)

          return created
        },
        read: async (path) => artifacts.get(path) ?? new Uint8Array()
      },
      concurrency: 1,
      documentId,
      fetch: async () => {
        extractionClaimed.resolve()
        await allowExtraction.promise

        return new Response("SECTION 1. GENERIC CLAIM.", { headers: { "content-type": "text/plain" } })
      },
      maximumAttempts: 2
    })

    await extractionClaimed.promise
    await expect(
      database.query.billDocuments.findFirst({ where: eq(schema.billDocuments.id, documentId) })
    ).resolves.toMatchObject({
      ocrCompletedAt: null,
      ocrPageCount: null,
      ocrProvider: null,
      ocrStatus: null,
      processingStatus: "processing"
    })
    allowExtraction.resolve()
    await expect(processing).resolves.toMatchObject({ counts: { processed: 1 } })
  })

  it("claims pending documents once and enforces the configured attempt ceiling", async () => {
    await seedBillPrerequisites()
    const documentId = "bill:us:119:hr:1234:document:atomic-claim"
    const exhaustedDocumentId = "bill:us:119:hr:1234:document:attempts-exhausted"
    await database.insert(schema.billDocuments).values([
      {
        billId: "bill:us:119:hr:1234",
        classification: "analysis",
        id: documentId,
        sourceUrl: "https://example.test/atomic-claim.txt",
        title: "Atomic claim document"
      },
      {
        billId: "bill:us:119:hr:1234",
        classification: "analysis",
        id: exhaustedDocumentId,
        processingAttempts: 2,
        sourceUrl: "https://example.test/attempts-exhausted.txt",
        title: "Attempts exhausted document"
      }
    ])
    const artifacts = new Map<string, Uint8Array>()

    const artifactStore: ArtifactStore = {
      exists: async (path) => artifacts.has(path),
      put: async (path, bytes) => {
        const created = !artifacts.has(path)
        artifacts.set(path, bytes)

        return created
      },
      read: async (path) => artifacts.get(path) ?? new Uint8Array()
    }

    let fetches = 0

    const fetchDocument: typeof fetch = async () => {
      fetches += 1
      await new Promise((resolveDelay) => setTimeout(resolveDelay, 50))

      const response = new Response("SECTION 1. ATOMIC CLAIM.\nOnly one worker fetched this document.", {
        headers: { "content-type": "text/plain" }
      })

      Object.defineProperty(response, "url", { value: "https://example.test/atomic-claim.txt" })

      return response
    }

    const [first, overlapping] = await Promise.all([
      processPendingDocuments(database, {
        artifactStore,
        concurrency: 1,
        documentId,
        fetch: fetchDocument,
        maximumAttempts: 2
      }),
      processPendingDocuments(database, {
        artifactStore,
        concurrency: 1,
        documentId,
        fetch: fetchDocument,
        maximumAttempts: 2
      })
    ])

    expect([first.counts.processed, overlapping.counts.processed].sort((a, b) => a - b)).toEqual([0, 1])
    expect([first.counts.discovered, overlapping.counts.discovered].sort((a, b) => a - b)).toEqual([0, 1])
    expect(fetches).toBe(1)

    let exhaustedFetches = 0

    const exhausted = await processPendingDocuments(database, {
      artifactStore,
      concurrency: 1,
      documentId: exhaustedDocumentId,
      fetch: async () => {
        exhaustedFetches += 1

        return new Response("SECTION 1. SHOULD NOT RUN.", { headers: { "content-type": "text/plain" } })
      },
      maximumAttempts: 2
    })

    expect(exhausted).toMatchObject({ counts: { discovered: 0 } })
    expect(exhaustedFetches).toBe(0)
  })

  it("shards bill documents by canonical jurisdiction without omission or overlap", async () => {
    const shardCount = 64

    const california = {
      jurisdictionId: "jurisdiction:ca",
      sessionId: "session:ca:2025-2026",
      billId: "bill:ca:2025-2026:ab:1"
    }

    const texas = {
      jurisdictionId: "jurisdiction:tx",
      sessionId: "session:tx:2025-2026",
      billId: "bill:tx:2025-2026:hb:1"
    }

    const unknown = {
      jurisdictionId: "jurisdiction:unknown",
      sessionId: "session:unknown:2025-2026",
      billId: "bill:unknown:2025-2026:hb:1"
    }

    await database.insert(schema.jurisdictions).values([
      {
        classification: "state",
        countryCode: "US",
        id: california.jurisdictionId,
        name: "California",
        subdivisionCode: "CA"
      },
      {
        classification: "state",
        countryCode: "US",
        id: texas.jurisdictionId,
        name: "Texas",
        subdivisionCode: "TX"
      },
      {
        classification: "territory",
        countryCode: "US",
        id: unknown.jurisdictionId,
        name: "Unknown jurisdiction"
      }
    ])
    await database.insert(schema.legislativeSessions).values([
      {
        id: california.sessionId,
        identifier: "2025-2026",
        jurisdictionId: california.jurisdictionId,
        name: "2025-2026 Regular Session"
      },
      {
        id: texas.sessionId,
        identifier: "2025-2026",
        jurisdictionId: texas.jurisdictionId,
        name: "2025-2026 Regular Session"
      },
      {
        id: unknown.sessionId,
        identifier: "2025-2026",
        jurisdictionId: unknown.jurisdictionId,
        name: "2025-2026 Regular Session"
      }
    ])
    await database.insert(schema.bills).values([
      {
        id: california.billId,
        identifier: "AB 1",
        jurisdictionId: california.jurisdictionId,
        sessionId: california.sessionId,
        sourceUrl: "https://example.test/ca/ab-1",
        title: "California test bill"
      },
      {
        id: texas.billId,
        identifier: "HB 1",
        jurisdictionId: texas.jurisdictionId,
        sessionId: texas.sessionId,
        sourceUrl: "https://example.test/tx/hb-1",
        title: "Texas test bill"
      },
      {
        id: unknown.billId,
        identifier: "HB 1",
        jurisdictionId: unknown.jurisdictionId,
        sessionId: unknown.sessionId,
        sourceUrl: "https://example.test/unknown/hb-1",
        title: "Unknown jurisdiction test bill"
      }
    ])

    const documents = [
      ...["one", "two"].map((suffix) => ({
        billId: california.billId,
        classification: "bill-text",
        id: `${california.billId}:document:${suffix}`,
        sourceUrl: `https://example.test/ca/${suffix}.txt`,
        title: `California document ${suffix}`
      })),
      ...["one", "two"].map((suffix) => ({
        billId: texas.billId,
        classification: "bill-text",
        id: `${texas.billId}:document:${suffix}`,
        sourceUrl: `https://example.test/tx/${suffix}.txt`,
        title: `Texas document ${suffix}`
      })),
      {
        billId: unknown.billId,
        classification: "bill-text",
        id: `${unknown.billId}:document:retry`,
        nextAttemptAt: new Date("2026-08-19T00:00:00.000Z"),
        processingAttempts: 1,
        processingStatus: "failed" as const,
        sourceUrl: "https://example.test/unknown/retry.txt",
        title: "Unknown jurisdiction retry document"
      }
    ]

    await database.insert(schema.billDocuments).values(documents)

    const routedShards = new Map<string, number>()

    for (const jurisdiction of [california, texas, unknown]) {
      const matchingShards: number[] = []

      for (let shardIndex = 0; shardIndex < shardCount; shardIndex += 1) {
        const next = await nextDocumentBackfillAttempt(database, {
          jurisdictionId: jurisdiction.jurisdictionId,
          maximumAttempts: 4,
          shardCount,
          shardIndex
        })

        if (next.hasWork) {
          matchingShards.push(shardIndex)
        }
      }

      expect(matchingShards).toHaveLength(1)
      routedShards.set(jurisdiction.jurisdictionId, matchingShards[0]!)
    }

    expect(routedShards.get(california.jurisdictionId)).not.toBe(routedShards.get(texas.jurisdictionId))
    await expect(
      nextDocumentBackfillAttempt(database, {
        jurisdictionId: california.jurisdictionId,
        maximumAttempts: 4,
        shardCount,
        shardIndex: routedShards.get(california.jurisdictionId)!
      })
    ).resolves.toEqual({ hasWork: true })
    const unknownShard = routedShards.get(unknown.jurisdictionId)!
    await expect(
      nextDocumentBackfillAttempt(database, {
        maximumAttempts: 4,
        shardCount,
        shardIndex: unknownShard
      })
    ).resolves.toMatchObject({ hasWork: true })
    await expect(
      nextDocumentBackfillAttempt(database, {
        jurisdictionId: unknown.jurisdictionId,
        maximumAttempts: 4,
        shardCount,
        shardIndex: unknownShard
      })
    ).resolves.toMatchObject({ hasWork: true, nextAttemptAt: new Date("2026-08-19T00:00:00.000Z") })

    const fetchedUrls: string[] = []

    const artifactStore: ArtifactStore = {
      exists: async () => false,
      put: async () => true,
      read: async () => new Uint8Array()
    }

    const fetchDocument: typeof fetch = async (input) => {
      fetchedUrls.push(requestUrl(input))

      return new Response("SECTION 1. JURISDICTION SHARD.", { headers: { "content-type": "text/plain" } })
    }

    for (const jurisdiction of [california, texas]) {
      const shardIndex = routedShards.get(jurisdiction.jurisdictionId)
      await processPendingDocuments(database, {
        artifactStore,
        concurrency: 2,
        fetch: fetchDocument,
        jurisdictionId: jurisdiction.jurisdictionId,
        limit: 10,
        maximumAttempts: 4,
        shardCount,
        shardIndex: shardIndex!
      })
    }

    expect(fetchedUrls.sort()).toEqual(
      documents.flatMap((document) => (document.billId !== unknown.billId ? [document.sourceUrl] : [])).sort()
    )
    await expect(
      database
        .select({ id: schema.billDocuments.id })
        .from(schema.billDocuments)
        .where(eq(schema.billDocuments.processingStatus, "pending"))
        .then((records) =>
          records.filter(
            (record) =>
              record.id !== `${unknown.billId}:document:retry` &&
              documents.some((document) => document.id === record.id)
          )
        )
    ).resolves.toEqual([])
  })

  it("returns an interrupted claim to pending without consuming a provider attempt", async () => {
    await seedCaliforniaBill()
    const documentId = "bill:ca:2025-2026:ab:1:document:interrupted-claim"
    await database.insert(schema.billDocuments).values({
      billId: "bill:ca:2025-2026:ab:1",
      classification: "bill-text",
      id: documentId,
      lastAttemptAt: new Date("2026-08-18T00:00:00.000Z"),
      processingAttempts: 2,
      processingStatus: "processing",
      sourceUrl: "https://example.test/ca/interrupted.txt",
      title: "Interrupted California document"
    })

    const cutoff = new Date("2026-08-18T00:01:00.000Z")
    await expect(requeueInterruptedDocuments(database, cutoff)).resolves.toBe(1)
    await expect(requeueInterruptedDocuments(database, cutoff)).resolves.toBe(0)
    await expect(
      database.query.billDocuments.findFirst({ where: eq(schema.billDocuments.id, documentId) })
    ).resolves.toMatchObject({
      processingAttempts: 1,
      processingStatus: "pending"
    })
  })

  it("recovers only the current Trigger run's interrupted document attempt", async () => {
    await seedCaliforniaBill()
    const workflowExecutionId = "run_retry_owns_interrupted_lease"
    const operation = "process-documents-shard-4"
    const scopeKey = "shard:4-of-64"
    const startedAt = new Date("2026-08-18T01:00:00.000Z")
    const ownedDocumentId = "bill:ca:2025-2026:ab:1:document:owned-retry-claim"
    const olderDocumentId = "bill:ca:2025-2026:ab:1:document:older-unowned-claim"
    await database.insert(schema.billDocuments).values([
      {
        billId: "bill:ca:2025-2026:ab:1",
        classification: "bill-text",
        id: olderDocumentId,
        lastAttemptAt: new Date("2026-08-18T00:59:00.000Z"),
        processingAttempts: 1,
        processingStatus: "processing",
        sourceUrl: "https://example.test/ca/older.txt",
        title: "Older unrelated interrupted document"
      },
      {
        billId: "bill:ca:2025-2026:ab:1",
        classification: "bill-text",
        id: ownedDocumentId,
        lastAttemptAt: new Date("2026-08-18T01:00:01.000Z"),
        processingAttempts: 1,
        processingStatus: "processing",
        sourceUrl: "https://example.test/ca/owned.txt",
        title: "Current retry interrupted document"
      }
    ])
    await database.insert(schema.ingestionRuns).values({
      correlationId: "retry-recovery-test",
      operation,
      scope: { scopeKey },
      source: "documents",
      startedAt,
      workflowExecutionId
    })
    await database.insert(schema.ingestionLocks).values({
      acquiredAt: new Date("2026-08-18T00:59:59.000Z"),
      expiresAt: new Date("2026-08-18T01:30:00.000Z"),
      operation,
      ownerId: "00000000-0000-4000-8000-000000000001",
      scopeKey,
      source: "documents"
    })

    const recovered = await recoverRetriedIngestionJob(database, {
      operation,
      scopeKey,
      source: "documents",
      workflowExecutionId
    })

    expect(recovered).toMatchObject({ releasedLease: true, startedAt })
    await expect(
      requeueInterruptedDocuments(
        database,
        new Date("2026-08-18T01:01:00.000Z"),
        10,
        { count: 64, index: 4 },
        {},
        startedAt
      )
    ).resolves.toBe(1)
    await expect(
      database.query.billDocuments.findFirst({ where: eq(schema.billDocuments.id, ownedDocumentId) })
    ).resolves.toMatchObject({ processingAttempts: 0, processingStatus: "pending" })
    await expect(
      database.query.billDocuments.findFirst({ where: eq(schema.billDocuments.id, olderDocumentId) })
    ).resolves.toMatchObject({ processingAttempts: 1, processingStatus: "processing" })
    await expect(
      database.select().from(schema.ingestionLocks).where(eq(schema.ingestionLocks.scopeKey, scopeKey))
    ).resolves.toEqual([])
  })

  it("records transient failure categories and honors durable retry timing", async () => {
    await seedBillPrerequisites()
    const documentId = "bill:us:119:hr:1234:document:retry-backoff"
    await database.insert(schema.billDocuments).values({
      billId: "bill:us:119:hr:1234",
      classification: "analysis",
      id: documentId,
      sourceUrl: "https://example.test/retry-backoff.txt",
      title: "Retry backoff document"
    })

    const artifactStore: ArtifactStore = {
      exists: async () => false,
      put: async () => true,
      read: async () => new Uint8Array()
    }

    const failed = await processPendingDocuments(database, {
      artifactStore,
      concurrency: 1,
      documentId,
      fetch: async () => {
        throw new TypeError("fetch failed")
      },
      maximumAttempts: 3
    })

    expect(failed.failures).toEqual([
      expect.objectContaining({ category: "download-transient", identifier: documentId, retryable: true })
    ])
    const persisted = await database.query.billDocuments.findFirst({ where: eq(schema.billDocuments.id, documentId) })
    expect(persisted).toMatchObject({
      processingAttempts: 1,
      processingErrorCategory: "download-transient",
      processingStatus: "pending"
    })
    expect(persisted?.nextAttemptAt?.getTime()).toBeGreaterThan(Date.now())

    const deferred = await processPendingDocuments(database, {
      artifactStore,
      concurrency: 1,
      documentId,
      failureCategory: "download-transient",
      fetch: async () => new Response("SECTION 1. DEFERRED."),
      maximumAttempts: 3,
      status: "pending"
    })

    expect(deferred).toMatchObject({ counts: { discovered: 0 } })

    await database
      .update(schema.billDocuments)
      .set({ nextAttemptAt: new Date(0) })
      .where(eq(schema.billDocuments.id, documentId))

    const recovered = await processPendingDocuments(database, {
      artifactStore,
      concurrency: 1,
      documentId,
      failureCategory: "download-transient",
      fetch: async () => new Response("SECTION 1. RECOVERED."),
      maximumAttempts: 3,
      status: "pending"
    })

    expect(recovered).toMatchObject({ counts: { processed: 1 } })
    await expect(
      database.query.billDocuments.findFirst({ where: eq(schema.billDocuments.id, documentId) })
    ).resolves.toMatchObject({ processingAttempts: 2, processingStatus: "processed" })

    await database
      .update(schema.billDocuments)
      .set({
        nextAttemptAt: null,
        processingAttempts: 2,
        processingError: null,
        processingErrorCategory: null,
        processingStatus: "pending"
      })
      .where(eq(schema.billDocuments.id, documentId))

    const exhausted = await processPendingDocuments(database, {
      artifactStore,
      concurrency: 1,
      documentId,
      fetch: async () => {
        throw new TypeError("fetch failed")
      },
      maximumAttempts: 3
    })

    expect(exhausted.failures).toEqual([
      expect.objectContaining({ category: "download-transient", identifier: documentId, retryable: false })
    ])
    await expect(
      database.query.billDocuments.findFirst({ where: eq(schema.billDocuments.id, documentId) })
    ).resolves.toMatchObject({ nextAttemptAt: null, processingAttempts: 3, processingStatus: "failed" })
  })

  it("prepares only the selected known document defect cohort for bounded reprocessing", async () => {
    await seedBillPrerequisites()
    const californiaId = "bill:us:119:hr:1234:document:california-false-success"
    const alaskaId = "bill:us:119:hr:1234:document:alaska-pdf-label"
    const arkansasId = "bill:us:119:hr:1234:document:arkansas-ftp"
    const hawaiiId = "bill:us:119:hr:1234:document:hawaii-data-archive"
    const hawaiiNonCandidateId = "bill:us:119:hr:1234:document:hawaii-non-candidate"
    const imageId = "bill:us:119:hr:1234:document:image-ocr"
    const inaccessibleId = "bill:us:119:hr:1234:document:inaccessible-host"
    const officeId = "bill:us:119:hr:1234:document:office-open-xml"
    await database.insert(schema.billDocuments).values([
      {
        billId: "bill:us:119:hr:1234",
        classification: "bill-text",
        contentType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        id: officeId,
        processingAttempts: 1,
        processingError:
          "Unsupported document content type: application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        processingErrorCategory: "unsupported-format",
        processingStatus: "unsupported",
        sourceUrl: "https://example.test/bill.docx",
        title: "Office Open XML document"
      },
      {
        billId: "bill:us:119:hr:1234",
        classification: "bill-text",
        id: arkansasId,
        processingAttempts: 1,
        processingError: "Document URL must use HTTPS",
        processingErrorCategory: "unsafe-url",
        processingStatus: "unsupported",
        sourceUrl: "ftp://www.arkleg.state.ar.us/Bills/2017S1/Public/HB1001.pdf",
        title: "Arkansas FTP document"
      },
      {
        billId: "bill:us:119:hr:1234",
        blobPath: "documents/california.xml",
        classification: "bill-text",
        contentHash,
        contentType: "application/pdf",
        id: californiaId,
        processingAttempts: 2,
        processingStatus: "processed",
        sourceUrl:
          "https://leginfo.legislature.ca.gov/faces/billPdf.xhtml?bill_id=202320240SB681&version=20230SB68198AMD",
        text: "Download Bill PDF",
        title: "California false success"
      },
      {
        billId: "bill:us:119:hr:1234",
        blobPath: "documents/alaska.pdf",
        classification: "bill-text",
        contentType: "pdf",
        id: alaskaId,
        processingAttempts: 1,
        processingError: "Unsupported document content type: pdf",
        processingStatus: "unsupported",
        sourceUrl: "https://www.akleg.gov/basis/Bill/Text/34?Hsid=HB0001A",
        title: "Alaska PDF label"
      },
      {
        billId: "bill:us:119:hr:1234",
        classification: "bill-text",
        contentType: "image/gif",
        id: imageId,
        processingError: "Unsupported document content type: image/gif",
        processingErrorCategory: "unsupported-format",
        processingStatus: "unsupported",
        sourceUrl: "https://example.test/bill.gif",
        title: "Image document"
      },
      {
        billId: "bill:us:119:hr:1234",
        classification: "bill-text",
        id: hawaiiId,
        processingAttempts: 3,
        processingError: "Document download failed with HTTP 403",
        processingErrorCategory: "download-permanent",
        processingStatus: "unsupported",
        sourceUrl: "https://www.capitol.hawaii.gov/session2020/commreports/GM501_SSCR3593_.PDF",
        title: "Hawaii committee report"
      },
      {
        billId: "bill:us:119:hr:1234",
        classification: "bill-text",
        id: hawaiiNonCandidateId,
        processingAttempts: 3,
        processingError: "Document download failed with HTTP 403",
        processingErrorCategory: "download-permanent",
        processingStatus: "unsupported",
        sourceUrl: "https://www.capitol.hawaii.gov/session2020/House/GM501_SSCR3593_.PDF",
        title: "Hawaii navigation page"
      },
      {
        billId: "bill:us:119:hr:1234",
        classification: "bill-text",
        id: inaccessibleId,
        processingError: "fetch failed: getaddrinfo ENOTFOUND alisondb.legislature.state.al.us",
        processingErrorCategory: "download-transient",
        processingStatus: "failed",
        sourceUrl:
          "https://alisondb.legislature.state.al.us/ALISON/SearchableInstruments/2017RS/PrintFiles/HB1-int.pdf",
        title: "Unavailable Alabama document"
      }
    ])
    await database.insert(schema.documentSections).values({
      contentHash,
      documentId: californiaId,
      id: `${californiaId}:section:0`,
      ordinal: 0,
      sourceEndOffset: 17,
      sourceStartOffset: 0,
      text: "Download Bill PDF"
    })

    await expect(prepareDocumentRemediation(database, "california-bill-pdf", 1)).resolves.toEqual({
      identifiers: [californiaId],
      prepared: 1
    })
    await expect(prepareDocumentRemediation(database, "alaska-pdf-label", 1)).resolves.toEqual({
      identifiers: [alaskaId],
      prepared: 1
    })
    await expect(prepareDocumentRemediation(database, "arkansas-ftp", 1)).resolves.toEqual({
      identifiers: [arkansasId],
      prepared: 1
    })
    await expect(prepareDocumentRemediation(database, "hawaii-data-archive", 10)).resolves.toEqual({
      identifiers: [hawaiiId],
      prepared: 1
    })
    await expect(prepareDocumentRemediation(database, "image-ocr", 1)).resolves.toEqual({
      identifiers: [imageId],
      prepared: 1
    })
    await expect(prepareDocumentRemediation(database, "inaccessible-hosts", 1)).resolves.toEqual({
      identifiers: [inaccessibleId],
      prepared: 1
    })
    await expect(prepareDocumentRemediation(database, "office-open-xml", 1)).resolves.toEqual({
      identifiers: [officeId],
      prepared: 1
    })

    const california = await database.query.billDocuments.findFirst({
      where: eq(schema.billDocuments.id, californiaId)
    })

    const alaska = await database.query.billDocuments.findFirst({ where: eq(schema.billDocuments.id, alaskaId) })
    const arkansas = await database.query.billDocuments.findFirst({ where: eq(schema.billDocuments.id, arkansasId) })
    const hawaii = await database.query.billDocuments.findFirst({ where: eq(schema.billDocuments.id, hawaiiId) })

    const hawaiiNonCandidate = await database.query.billDocuments.findFirst({
      where: eq(schema.billDocuments.id, hawaiiNonCandidateId)
    })

    const image = await database.query.billDocuments.findFirst({ where: eq(schema.billDocuments.id, imageId) })

    const inaccessible = await database.query.billDocuments.findFirst({
      where: eq(schema.billDocuments.id, inaccessibleId)
    })

    const office = await database.query.billDocuments.findFirst({ where: eq(schema.billDocuments.id, officeId) })
    expect(california).toMatchObject({
      blobPath: null,
      contentHash: null,
      contentType: null,
      processingAttempts: 0,
      processingStatus: "pending",
      text: null
    })
    expect(alaska).toMatchObject({
      blobPath: "documents/alaska.pdf",
      contentType: "pdf",
      processingAttempts: 0,
      processingError: null,
      processingStatus: "pending"
    })
    expect(arkansas).toMatchObject({
      processingAttempts: 0,
      processingError: null,
      processingErrorCategory: null,
      processingStatus: "pending",
      sourceUrl: "ftp://www.arkleg.state.ar.us/Bills/2017S1/Public/HB1001.pdf"
    })
    expect(hawaii).toMatchObject({
      processingAttempts: 0,
      processingError: null,
      processingErrorCategory: null,
      processingStatus: "pending",
      sourceUrl: "https://www.capitol.hawaii.gov/session2020/commreports/GM501_SSCR3593_.PDF"
    })
    expect(hawaiiNonCandidate).toMatchObject({
      processingAttempts: 3,
      processingError: "Document download failed with HTTP 403",
      processingErrorCategory: "download-permanent",
      processingStatus: "unsupported",
      sourceUrl: "https://www.capitol.hawaii.gov/session2020/House/GM501_SSCR3593_.PDF"
    })
    expect(image).toMatchObject({ processingErrorCategory: "ocr-required", processingStatus: "unsupported" })
    expect(inaccessible).toMatchObject({
      processingErrorCategory: "source-inaccessible",
      processingStatus: "unsupported"
    })
    expect(office).toMatchObject({
      processingAttempts: 0,
      processingError: null,
      processingErrorCategory: null,
      processingStatus: "pending"
    })
    await expect(
      database.query.documentSections.findFirst({ where: eq(schema.documentSections.documentId, californiaId) })
    ).resolves.toBeUndefined()
  })

  it("processes, indexes, and embeds supporting-material sections", async () => {
    await seedBillPrerequisites()
    const materialId = "material:us:119:committee-report:1"
    await database.insert(schema.supportingMaterials).values({
      classification: "committee-report",
      id: materialId,
      jurisdictionId: "jurisdiction:us",
      sourceId: "committee-report-1",
      sourceUrl: "https://example.test/committee-report.txt",
      title: "Committee report on federal data"
    })
    const artifacts = new Map<string, Uint8Array>()

    const artifactStore: ArtifactStore = {
      exists: async (path) => artifacts.has(path),
      put: async (path, bytes) => {
        const created = !artifacts.has(path)
        artifacts.set(path, bytes)

        return created
      },
      read: async (path) => artifacts.get(path) ?? new Uint8Array()
    }

    const fetchMaterial: typeof fetch = async () => {
      const response = new Response("SECTION 1. FINDINGS.\nThe committee found improved public data access.", {
        headers: { "content-type": "text/plain; charset=utf-8" }
      })

      Object.defineProperty(response, "url", { value: "https://example.test/committee-report.txt" })

      return response
    }

    await expect(
      processPendingSupportingMaterials(database, {
        artifactStore,
        concurrency: 1,
        fetch: fetchMaterial,
        materialId
      })
    ).resolves.toMatchObject({ counts: { failed: 0, processed: 1, read: 1 } })
    const route = embeddingRouteFor("supporting-material-section")
    const embedding = Array.from({ length: route.dimensions }, () => 0.1)

    const embeddingClient = {
      embed: async (input: string[]) => ({ embeddings: input.map(() => embedding), model: route.model })
    }

    await expect(
      embedSupportingMaterialSections(database, embeddingClient, { materialId, rolloutId: "test" })
    ).resolves.toEqual({
      complete: true,
      cursor: "",
      embedded: 1,
      scanned: 1,
      skipped: 0
    })
    await expect(
      embedSupportingMaterialSections(database, embeddingClient, { materialId, rolloutId: "test" })
    ).resolves.toEqual({
      complete: true,
      cursor: "",
      embedded: 0,
      scanned: 1,
      skipped: 1
    })
  })

  it("reconciles retained event links idempotently and rejects changed evidence without losing links", async () => {
    await seedBillPrerequisites()
    const eventId = "event:integration:retained-reconciliation"

    const snapshot: EventSnapshot = {
      event: {
        id: eventId,
        jurisdictionId: "jurisdiction:wa",
        name: "Retained hearing",
        sourceId: "retained-reconciliation",
        startAt: new Date("2026-01-10T18:00:00Z"),
        status: "scheduled",
        canonicalFactsComplete: true
      },
      agendaItems: [
        {
          agendaItem: { id: `${eventId}:agenda:1`, eventId, ordinal: 0, description: "SB 5678" },
          amendmentIds: [],
          billIds: [],
          materialIds: []
        }
      ],
      documents: [],
      participants: [],
      sessionIds: ["session:wa:2025-2026"]
    }

    await upsertEventSnapshots(database, [snapshot])

    const linked: EventSnapshot = {
      ...snapshot,
      agendaItems: snapshot.agendaItems.map((item) => ({ ...item, billIds: ["bill:wa:2025-2026:sb:5678"] }))
    }

    for (let replay = 0; replay < 2; replay++) {
      await expect(
        reconcileEventSnapshotRelationships(database, [linked], { refreshReadiness: true })
      ).resolves.toEqual({ events: 1, billLinks: 1, organizationLinks: 0 })
    }

    const readLinks = () =>
      database
        .select()
        .from(schema.eventAgendaItemBills)
        .where(eq(schema.eventAgendaItemBills.agendaItemId, `${eventId}:agenda:1`))

    const links = await readLinks()
    expect(links).toHaveLength(1)
    await expect(
      reconcileEventSnapshotRelationships(database, [
        {
          ...snapshot,
          event: { ...snapshot.event, name: "Stale source title" }
        }
      ])
    ).rejects.toThrow("Event changed or is missing")
    await expect(reconcileEventSnapshotRelationships(database, [{ ...snapshot, agendaItems: [] }])).rejects.toThrow(
      "Agenda changed"
    )
    expect(await readLinks()).toEqual(links)
    await expect(
      database.select().from(schema.eventSessions).where(eq(schema.eventSessions.eventId, eventId))
    ).resolves.toHaveLength(1)
  })

  it("records committed event changes and keeps replays and rollbacks silent", async () => {
    await seedBillPrerequisites()

    const insertedRun = await database
      .insert(schema.ingestionRuns)
      .values({ operation: "validate-change-events", source: "integration-test" })
      .returning({ id: schema.ingestionRuns.id })

    const runId = insertedRun[0]!.id
    const eventId = "event:integration:wa-data-hearing"

    const baseEvent = {
      id: eventId,
      jurisdictionId: "jurisdiction:wa",
      name: "Data Committee Hearing",
      sourceId: "wa-data-hearing",
      startAt: new Date("2026-01-10T18:00:00Z"),
      status: "scheduled"
    }

    const snapshot = (event: typeof baseEvent & { isDeleted?: boolean }) => ({
      agendaItems: [],
      documents: [],
      event,
      participants: []
    })

    await withIngestionRun(runId, () => upsertEventSnapshots(database, [snapshot(baseEvent)]))
    await withIngestionRun(runId, () => upsertEventSnapshots(database, [snapshot(baseEvent)]))
    await withIngestionRun(runId, () =>
      upsertEventSnapshots(database, [snapshot({ ...baseEvent, name: "Corrected Data Committee Hearing" })])
    )

    const rescheduled = {
      ...baseEvent,
      name: "Corrected Data Committee Hearing",
      startAt: new Date("2026-01-10T19:00:00Z")
    }

    await withIngestionRun(runId, () => upsertEventSnapshots(database, [snapshot(rescheduled)]))
    const cancelled = { ...rescheduled, status: "cancelled" }
    await withIngestionRun(runId, () => upsertEventSnapshots(database, [snapshot(cancelled)]))
    await withIngestionRun(runId, () => upsertEventSnapshots(database, [snapshot({ ...cancelled, isDeleted: true })]))

    await expect(
      database
        .select({ changeType: schema.changeEvents.changeType })
        .from(schema.changeEvents)
        .where(eq(schema.changeEvents.recordId, eventId))
        .orderBy(schema.changeEvents.observedAt)
    ).resolves.toEqual([
      { changeType: "create" },
      { changeType: "update" },
      { changeType: "reschedule" },
      { changeType: "cancel" },
      { changeType: "delete" }
    ])

    const failedEvent = { ...baseEvent, id: "event:integration:failed", sourceId: "failed" }
    await expect(
      withIngestionRun(runId, () =>
        upsertEventSnapshots(database, [
          {
            agendaItems: [
              {
                agendaItem: {
                  description: "Invalid agenda item",
                  eventId: failedEvent.id,
                  id: `${failedEvent.id}:agenda:1`,
                  ordinal: -1
                },
                amendmentIds: [],
                billIds: [],
                materialIds: []
              }
            ],
            documents: [],
            event: failedEvent,
            participants: []
          }
        ])
      )
    ).rejects.toMatchObject({ cause: { code: "23514", constraint: "event_agenda_items_ordinal_check" } })
    await expect(
      database.select().from(schema.changeEvents).where(eq(schema.changeEvents.recordId, failedEvent.id))
    ).resolves.toHaveLength(0)

    const actionId = "bill:wa:2025-2026:sb:5678:action:event-outcome"
    await database.insert(schema.billActions).values({
      billId: "bill:wa:2025-2026:sb:5678",
      description: "Committee recommendation adopted",
      id: actionId,
      ordinal: 0
    })

    const outcome = {
      actionId,
      eventId,
      linkMethod: "explicit" as const,
      sourceReference: "openstates:agenda-result:wa-data-hearing"
    }

    await expect(linkEventOutcome(database, outcome)).resolves.toBe("inserted")
    await expect(linkEventOutcome(database, outcome)).resolves.toBe("unchanged")
    await expect(
      database.insert(schema.eventOutcomeLinks).values({
        actionId,
        eventId,
        id: "event-outcome:semantic-not-allowed",
        linkMethod: "semantic",
        sourceReference: "similar text"
      })
    ).rejects.toMatchObject({ cause: { code: "23514", constraint: "event_outcome_links_method_check" } })
  })

  it("replays from the first failed Open States record without duplicating committed records", async () => {
    await seedBillPrerequisites()
    // Bare organization references require the directory import, just as in the production pipeline.
    await database
      .insert(schema.organizations)
      .values({
        id: organizationId("openstates", "Washington House of Representatives"),
        jurisdictionId: "jurisdiction:wa",
        sourceId: "Washington House of Representatives",
        name: "Washington House of Representatives",
        classification: "chamber",
        chamber: "lower"
      })
      .onConflictDoNothing()

    const source = openStatesBillSchema.parse(
      JSON.parse(await readFile(new URL("../../tests/fixtures/openstates/wa-hb-1234.json", import.meta.url), "utf8"))
    )

    const replacement = {
      ...source,
      id: "ocd-bill/wa-hb-9999",
      identifier: "HB 9999",
      related_bills: [],
      sources: [{ url: "https://leg.wa.gov/billsummary?BillNumber=9999&Year=2025" }],
      title: "A replayable legislative record",
      votes: source.votes.map((vote, index) => ({ ...vote, id: `${vote.id ?? "vote"}-replay-${index}` }))
    }

    const options = { concurrency: 2, contentHash: "b".repeat(64), stream: "wa-restart-test" }

    const first = await importOpenStatesRecords(
      database,
      { jurisdictionCode: "wa", jurisdictionName: "Washington" },
      [source, { identifier: "invalid" }],
      options
    )

    expect(first.failures).toEqual([expect.objectContaining({ identifier: "invalid" })])
    expect(first).toMatchObject({ checkpoint: { complete: false, index: 1 }, counts: { failed: 1, inserted: 1 } })

    const replay = await importOpenStatesRecords(
      database,
      { jurisdictionCode: "wa", jurisdictionName: "Washington" },
      [source, replacement],
      options
    )

    expect(replay).toMatchObject({ checkpoint: { complete: true, index: 2 }, counts: { inserted: 1, skipped: 1 } })
    await expect(
      database.select().from(schema.bills).where(eq(schema.bills.id, "bill:wa:2025-2026:hb:9999"))
    ).resolves.toHaveLength(1)

    const repeated = await importOpenStatesRecords(
      database,
      { jurisdictionCode: "wa", jurisdictionName: "Washington" },
      [source, replacement],
      options
    )

    expect(repeated).toMatchObject({ counts: { failed: 0, skipped: 2 } })

    const changed = await importOpenStatesRecords(
      database,
      { jurisdictionCode: "wa", jurisdictionName: "Washington" },
      [source, { ...replacement, title: "A changed legislative record" }],
      { ...options, contentHash: "c".repeat(64) }
    )

    expect(changed).toMatchObject({ counts: { failed: 0, updated: 2 } })
    await expect(
      database
        .select({ title: schema.bills.title })
        .from(schema.bills)
        .where(eq(schema.bills.id, "bill:wa:2025-2026:hb:9999"))
    ).resolves.toEqual([{ title: "A changed legislative record" }])
  })

  it("keeps a GovInfo checkpoint before a transient failure and safely replays later packages", async () => {
    const xml = await readFile(
      new URL("../../tests/fixtures/govinfo/BILLSTATUS-119hr1234.xml", import.meta.url),
      "utf8"
    )

    let currentXml = xml
    let failFirstPackage = true

    const client = new GovInfoClient(
      new RetryingHttpClient({
        fetch: async (input) => {
          const url = requestUrl(input)

          if (url.endsWith("first.xml") && failFirstPackage) {
            failFirstPackage = false

            return new Response("temporary", { status: 503 })
          }

          return new Response(currentXml, { headers: { "content-type": "application/xml" } })
        },
        maxAttempts: 1,
        requestTimeoutMs: 1000
      })
    )

    const packages = [
      { billType: "hr", congress: 119, packageId: "first", url: new URL("https://example.test/first.xml") },
      { billType: "hr", congress: 119, packageId: "second", url: new URL("https://example.test/second.xml") }
    ]

    const first = await importGovInfoPackages(database, client, packages, { stream: "govinfo-restart-test" })
    expect(first).toMatchObject({ checkpoint: { complete: false, index: 0 }, counts: { failed: 1, read: 1 } })

    const replay = await importGovInfoPackages(database, client, packages, { stream: "govinfo-restart-test" })
    expect(replay).toMatchObject({ checkpoint: { complete: true, index: 2 }, counts: { failed: 0, read: 2 } })
    await expect(
      database
        .select({ versionCode: schema.billDocuments.versionCode })
        .from(schema.billDocuments)
        .where(eq(schema.billDocuments.billId, "bill:us:119:hr:1234"))
    ).resolves.toEqual(expect.arrayContaining([{ versionCode: "enr" }, { versionCode: "ih" }]))

    const identical = await importGovInfoPackages(database, client, packages, { stream: "govinfo-restart-test" })
    expect(identical).toMatchObject({ counts: { read: 0, skipped: 2 } })

    currentXml = xml.replace("Legislative Data Access Act", "Legislative Data Access Act, updated")

    const changed = await importGovInfoPackages(database, client, packages, {
      force: true,
      stream: "govinfo-restart-test"
    })

    expect(changed).toMatchObject({ counts: { failed: 0, updated: 2 } })
    await expect(
      database.query.bills.findFirst({ where: eq(schema.bills.id, "bill:us:119:hr:1234") })
    ).resolves.toMatchObject({
      title: "Legislative Data Access Act, updated"
    })

    const versions = await database
      .select({
        documentDate: schema.billDocuments.documentDate,
        id: schema.billDocuments.id,
        versionCode: schema.billDocuments.versionCode
      })
      .from(schema.billDocuments)
      .where(eq(schema.billDocuments.billId, "bill:us:119:hr:1234"))

    expect(new Set(versions.map((version) => version.id)).size).toBe(versions.length)
    expect(versions).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ versionCode: "enr" }),
        expect.objectContaining({ versionCode: "ih" })
      ])
    )
    expect(
      versions
        .filter(
          (version) => version.documentDate !== null && (version.versionCode === "ih" || version.versionCode === "enr")
        )
        .toSorted((left, right) => (left.documentDate ?? "").localeCompare(right.documentDate ?? ""))
        .map((version) => version.versionCode)
    ).toEqual(["ih", "enr"])

    await database
      .update(schema.syncCheckpoints)
      .set({ cursor: { complete: false, index: 1 } })
      .where(
        and(eq(schema.syncCheckpoints.source, "govinfo"), eq(schema.syncCheckpoints.stream, "govinfo-restart-test"))
      )
    currentXml = xml.replace("Legislative Data Access Act", "Legislative Data Access Act, resumed")

    const resumedRematerialization = await importGovInfoPackages(database, client, packages, {
      force: true,
      restart: false,
      stream: "govinfo-restart-test"
    })

    expect(resumedRematerialization).toMatchObject({
      checkpoint: { complete: true, index: 2 },
      counts: { failed: 0, skipped: 1, updated: 1 }
    })
    await expect(
      database.query.bills.findFirst({ where: eq(schema.bills.id, "bill:us:119:hr:1234") })
    ).resolves.toMatchObject({
      title: "Legislative Data Access Act, resumed"
    })
  })

  it("does not advance a GovInfo checkpoint past a retained package that fails normalization", async () => {
    const put = vi.fn<
      () => Promise<{
        bytes: number
        contentHash: string
        contentPath: string
        metadataPath: string
        unchanged: boolean
      }>
    >(async () => ({
      bytes: 1,
      contentHash: "a".repeat(64),
      contentPath: "source",
      metadataPath: "metadata",
      unchanged: false
    }))

    const source = {
      billType: "hr",
      congress: 119,
      packageId: "BILLSTATUS-119hr9998",
      url: new URL("https://example.test/BILLSTATUS-119hr9998.xml")
    }

    const result = await importGovInfoPackages(
      database,
      { getBillStatus: async () => "<billStatus><bill><congress>119</congress></bill></billStatus>" },
      [source],
      { force: true, sourceStore: { put }, stream: "govinfo-normalization-failure-test" }
    )

    expect(put).toHaveBeenCalledOnce()
    expect(result).toMatchObject({
      checkpoint: { complete: false, index: 0 },
      counts: { failed: 1, read: 0, skipped: 0 }
    })
    expect(result.failures[0]).toMatchObject({ identifier: source.packageId, retryable: false })
  })

  it("replays a partially failed Congress window without skipping or duplicating bills", async () => {
    const fields = z.record(z.string(), z.json())

    const fixture = z
      .looseObject({ actions: z.array(fields), bill: fields, cosponsors: z.array(fields) })
      .parse(
        JSON.parse(await readFile(new URL("../../tests/fixtures/congress/119-hr-1234.json", import.meta.url), "utf8"))
      )

    const references = [
      {
        congress: 119,
        number: "4321",
        type: "HR",
        updateDate: "2025-04-01T00:00:00Z",
        url: "https://api.congress.gov/v3/bill/119/hr/4321"
      },
      {
        congress: 119,
        number: "1234",
        type: "HR",
        updateDate: "2025-04-02T00:00:00Z",
        url: "https://api.congress.gov/v3/bill/119/hr/1234"
      }
    ]

    let failFirst = true
    let includeLaterUpdate = false

    const client = {
      getBillBundle: async (reference: (typeof references)[number]) => {
        if (reference.number === "4321" && failFirst) {
          failFirst = false
          throw new Error("controlled record failure")
        }

        return {
          ...fixture,
          actions:
            includeLaterUpdate && reference.number === "1234"
              ? [...fixture.actions, { actionDate: "2025-04-03", text: "Passed House" }]
              : fixture.actions,
          bill: {
            ...fixture.bill,
            number: reference.number,
            title: `Legislative Data Access Act ${reference.number}`,
            updateDate: reference.updateDate,
            url: reference.url
          },
          cosponsors:
            includeLaterUpdate && reference.number === "1234"
              ? [...fixture.cosponsors, { bioguideId: "E000003", fullName: "Representative Third" }]
              : fixture.cosponsors,
          textVersions:
            includeLaterUpdate && reference.number === "1234"
              ? [
                  {
                    date: "2025-04-03",
                    formats: [
                      {
                        type: "application/xml",
                        url: "https://www.govinfo.gov/content/pkg/BILLS-119hr1234eh/xml/BILLS-119hr1234eh.xml"
                      }
                    ],
                    type: "eh"
                  }
                ]
              : undefined
        }
      },
      listUpdated: async function* () {
        yield* references.map((reference) =>
          includeLaterUpdate && reference.number === "1234"
            ? { ...reference, updateDate: "2025-04-03T00:00:00Z" }
            : reference
        )
      }
    }

    const progress: Array<Readonly<JsonFields>> = []

    const options = {
      from: new Date("2025-03-01T00:00:00Z"),
      onProgress: (event: Readonly<JsonFields>) => progress.push(event),
      stream: "congress-restart-test",
      to: new Date("2025-05-01T00:00:00Z")
    }

    const first = await synchronizeCongress(database, client, options)
    expect(first).toMatchObject({ counts: { failed: 1 }, failures: [{ identifier: "119-HR-4321" }] })
    expect(first.checkpoint).toMatchObject({
      scannedThrough: options.to.toISOString(),
      recordRetries: [{ reference: references[0], attempts: 1 }]
    })
    expect(progress.map((event) => event.event)).toEqual(
      expect.arrayContaining(["checkpoint_start", "record_failed", "record_committed"])
    )

    const replay = await synchronizeCongress(database, client, options)
    expect(replay).toMatchObject({
      checkpoint: { canonicalId: "bill:us:119:hr:1234", updateDate: "2025-04-02T00:00:00Z", recordRetries: [] },
      counts: { failed: 0 }
    })
    expect(progress.map((event) => event.event)).toContain("checkpoint_committed")
    await expect(
      database.select().from(schema.bills).where(eq(schema.bills.id, "bill:us:119:hr:4321"))
    ).resolves.toHaveLength(1)

    const beforeIdentical = await Promise.all([
      database.select().from(schema.billActions).where(eq(schema.billActions.billId, "bill:us:119:hr:1234")),
      database.select().from(schema.billSponsors).where(eq(schema.billSponsors.billId, "bill:us:119:hr:1234"))
    ])

    const identical = await synchronizeCongress(database, client, options)
    expect(identical).toMatchObject({ counts: { failed: 0, unchanged: 2 } })

    const afterIdentical = await Promise.all([
      database.select().from(schema.billActions).where(eq(schema.billActions.billId, "bill:us:119:hr:1234")),
      database.select().from(schema.billSponsors).where(eq(schema.billSponsors.billId, "bill:us:119:hr:1234"))
    ])

    expect(afterIdentical.map((rows) => rows.length)).toEqual(beforeIdentical.map((rows) => rows.length))

    includeLaterUpdate = true
    const later = await synchronizeCongress(database, client, options)
    expect(later).toMatchObject({ counts: { failed: 0 } })
    await expect(
      database.select().from(schema.billActions).where(eq(schema.billActions.billId, "bill:us:119:hr:1234"))
    ).resolves.toHaveLength(beforeIdentical[0].length + 1)
    await expect(
      database.select().from(schema.billSponsors).where(eq(schema.billSponsors.billId, "bill:us:119:hr:1234"))
    ).resolves.toHaveLength(beforeIdentical[1].length + 1)
    await expect(
      database.select().from(schema.billDocuments).where(eq(schema.billDocuments.billId, "bill:us:119:hr:1234"))
    ).resolves.toEqual(expect.arrayContaining([expect.objectContaining({ versionCode: "eh" })]))

    let interruptAfterFirstRecord = true

    const pageClient = {
      getBillBundle: async (reference: (typeof references)[number]) => {
        if (reference.number === "1234" && interruptAfterFirstRecord) {
          interruptAfterFirstRecord = false
          throw new Error("controlled page interruption")
        }

        return {
          ...fixture,
          bill: {
            ...fixture.bill,
            number: reference.number,
            title: `Legislative Data Access Act ${reference.number}`,
            updateDate: reference.updateDate,
            url: reference.url
          }
        }
      },
      listUpdated: async function* () {
        yield* references
      }
    }

    const pageOptions = { ...options, onProgress: undefined, stream: "congress-page-commit-test" }
    const interruptedPage = await synchronizeCongress(database, pageClient, pageOptions)
    expect(interruptedPage).toMatchObject({ counts: { failed: 1 } })
    await expect(
      database.query.syncCheckpoints.findFirst({
        where: (table, operators) =>
          operators.and(operators.eq(table.source, "congress"), operators.eq(table.stream, pageOptions.stream))
      })
    ).resolves.toMatchObject({ cursor: { canonicalId: "bill:us:119:hr:4321" } })

    const pageReplay = await synchronizeCongress(database, pageClient, pageOptions)
    expect(pageReplay).toMatchObject({
      checkpoint: { canonicalId: "bill:us:119:hr:1234" },
      counts: { failed: 0 }
    })
    await expect(
      database.select().from(schema.bills).where(eq(schema.bills.id, "bill:us:119:hr:1234"))
    ).resolves.toHaveLength(1)
  })

  it("validates the assembled ingestion corpus", async () => {
    await seedBillPrerequisites()
    await database.insert(schema.organizations).values({
      classification: "committee",
      id: "organization:openstates:wa-data-committee",
      jurisdictionId: "jurisdiction:wa",
      name: "House Data Committee",
      sourceId: "wa-data-committee"
    })
    await database.insert(schema.votes).values({
      id: "vote:openstates:organization-target",
      motion: "Election of committee chair",
      organizationId: "organization:openstates:wa-data-committee",
      sourceId: "organization-target"
    })
    const validation = await validateCorpus(database)
    expect(validation).toMatchObject({
      criticalIssues: expect.any(Number),
      metrics: {
        missingAmendmentEmbeddings: expect.any(Number),
        missingBillEmbeddings: expect.any(Number),
        missingDocumentSectionEmbeddings: expect.any(Number),
        missingSupportingMaterialSectionEmbeddings: expect.any(Number)
      },
      valid: false
    })
    expect(validation.criticalIssues).toBeGreaterThan(0)
    expect(
      validation.metrics.missingAmendmentEmbeddings +
        validation.metrics.missingBillEmbeddings +
        validation.metrics.missingDocumentSectionEmbeddings +
        validation.metrics.missingSupportingMaterialSectionEmbeddings
    ).toBeGreaterThan(0)
  })
})
