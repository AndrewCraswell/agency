import type { JsonValue } from "@repo/legislation-core/input"
import type { PoolConfig } from "pg"
import { afterEach, beforeEach, expect, it, vi } from "vite-plus/test"
import { ZodError } from "zod"
import { runRegulatoryPreparationDispatch } from "./regulatory-preparation-dispatch.js"

const mocks = vi.hoisted(() => ({
  pool: vi.fn<(options: PoolConfig) => void>(),
  end: vi.fn<() => Promise<void>>(),
  query: vi.fn<() => Promise<{ rows: { name: string }[] }>>(),
  submit: vi.fn<typeof import("../../ingestion/regulations/preparation-dispatch.js").submitLegalPreparation>(),
  register:
    vi.fn<typeof import("../../ingestion/regulations/preparation-dispatch.js").registerLegalPreparationDispatch>(),
  plan: vi.fn<typeof import("../../ingestion/regulations/preparation-plan.js").planLegalPreparationPage>(),
  recover: vi.fn<typeof import("../../ingestion/regulations/preparation-recovery.js").recoverLegalPreparationPage>(),
  key: vi.fn<(key: string, options: { scope: string }) => Promise<string>>(),
  trigger:
    vi.fn<(task: string, payload: JsonValue | undefined, options: JsonValue | undefined) => Promise<{ id: string }>>()
}))

vi.mock("pg", () => ({
  default: {
    Pool: class {
      constructor(options: PoolConfig) {
        mocks.pool(options)
      }
      query = mocks.query
      end = mocks.end
    }
  }
}))

vi.mock("@trigger.dev/sdk", () => ({
  task: <Task>(value: Task) => value,
  tasks: { trigger: mocks.trigger },
  idempotencyKeys: { create: mocks.key }
}))

vi.mock("../../ingestion/regulations/preparation-dispatch.js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../ingestion/regulations/preparation-dispatch.js")>()),
  submitLegalPreparation: mocks.submit,
  registerLegalPreparationDispatch: mocks.register
}))

vi.mock("../../ingestion/regulations/preparation-plan.js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../ingestion/regulations/preparation-plan.js")>()),
  planLegalPreparationPage: mocks.plan
}))

vi.mock("../../ingestion/regulations/preparation-recovery.js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../ingestion/regulations/preparation-recovery.js")>()),
  recoverLegalPreparationPage: mocks.recover
}))

const dispatch = {
  waveId: "00000000-0000-4000-8000-000000000001",
  scope: { kind: "edition", id: "00000000-0000-4000-8000-000000000002" },
  model: "openai/text-embedding-3-small"
}

const manifestAdmission = {
  contract: "legal-passage-manifest-admission" as const,
  catalogHash: "d".repeat(64),
  model: dispatch.model,
  tokenizerId: "tokenizer",
  scopeKind: "edition" as const,
  partitions: [{ ownerId: dispatch.scope.id, versions: 1, passages: 1 }]
}

beforeEach(() => {
  vi.resetAllMocks()
  vi.stubEnv("DATABASE_URL", "postgresql://source/canonical")
  mocks.query.mockResolvedValue({ rows: [{ name: "canonical" }] })
  mocks.key.mockResolvedValue("global-key")
  mocks.trigger.mockResolvedValue({ id: "run" })
  mocks.recover.mockResolvedValue({
    waveId: dispatch.waveId,
    executed: true,
    results: [{ dispatchId: "a".repeat(64), disposition: "submitted", runId: "run" }],
    nextAfterId: null
  })
  mocks.submit.mockImplementation(async (_pool, _value, submit) => {
    const result = await submit(
      {
        scope: { kind: "edition", id: dispatch.scope.id },
        model: "openai/text-embedding-3-small",
        limit: 10,
        retryBlocked: false
      },
      { idempotencyKey: "durable-key", idempotencyKeyTTL: "7d" }
    )

    return { dispatchId: "a".repeat(64), runId: result.id, attempt: 0, reused: false }
  })
})

afterEach(() => vi.unstubAllEnvs())

it("plans source references without submitting preparation children", async () => {
  const plan = {
    waveId: dispatch.waveId,
    source: "ecfr",
    model: dispatch.model,
    publishedBefore: "2026-09-15T00:00:00Z",
    manifestAdmission
  }

  mocks.plan.mockResolvedValue({
    waveId: dispatch.waveId,
    planned: 0,
    selectedCount: 0,
    afterId: null,
    exhausted: true,
    dispatchIds: [],
    submitted: false
  })
  expect(await runRegulatoryPreparationDispatch({ plan })).toMatchObject({ planned: 0, submitted: false })
  expect(mocks.plan).toHaveBeenCalledOnce()
  expect(mocks.trigger).not.toHaveBeenCalled()
  expect(mocks.submit).not.toHaveBeenCalled()
  expect(mocks.end).toHaveBeenCalledOnce()
})

it("continues bounded manifest planning only after closing the database pool", async () => {
  const controller = {
    waveId: dispatch.waveId,
    source: "ecfr" as const,
    model: dispatch.model,
    publishedBefore: "2026-09-15T00:00:00Z",
    manifestAdmission
  }

  mocks.plan.mockResolvedValue({
    waveId: dispatch.waveId,
    planned: 1,
    selectedCount: 1,
    afterId: dispatch.scope.id,
    exhausted: false,
    dispatchIds: ["a".repeat(64)],
    submitted: false
  })
  await expect(runRegulatoryPreparationDispatch({ controller })).resolves.toMatchObject({
    planned: 1,
    selectedCount: 1,
    continuationRunId: "run"
  })
  expect(mocks.trigger).toHaveBeenCalledWith(
    "regulatory-preparation-dispatch",
    { controller: expect.objectContaining({ waveId: dispatch.waveId }) },
    { idempotencyKey: "global-key", idempotencyKeyTTL: "7d" }
  )
  expect(mocks.key).toHaveBeenCalledWith(expect.stringMatching(/^legal-preparation-plan:[a-f0-9]{64}$/), {
    scope: "global"
  })
  expect(mocks.end.mock.invocationCallOrder[0]).toBeLessThan(mocks.trigger.mock.invocationCallOrder[0]!)
  expect(mocks.recover).not.toHaveBeenCalled()
})

it("stops controller planning at exact admitted exhaustion", async () => {
  mocks.plan.mockResolvedValue({
    waveId: dispatch.waveId,
    planned: 0,
    selectedCount: 1,
    afterId: dispatch.scope.id,
    exhausted: true,
    dispatchIds: [],
    submitted: false
  })
  await expect(
    runRegulatoryPreparationDispatch({
      controller: {
        waveId: dispatch.waveId,
        source: "ecfr",
        model: dispatch.model,
        publishedBefore: "2026-09-15T00:00:00Z",
        manifestAdmission
      }
    })
  ).resolves.toMatchObject({ exhausted: true, continuationRunId: null })
  expect(mocks.trigger).not.toHaveBeenCalled()
})

it("plans and submits one bounded pending-outbox admission page with an explicit model", async () => {
  const admission = {
    waveId: dispatch.waveId,
    source: "ecfr" as const,
    model: dispatch.model,
    publishedBefore: "2026-09-15T00:00:00Z",
    pendingOnly: true as const,
    manifestAdmission
  }

  mocks.plan.mockResolvedValue({
    waveId: dispatch.waveId,
    planned: 1,
    selectedCount: 1,
    afterId: dispatch.scope.id,
    exhausted: true,
    dispatchIds: ["a".repeat(64)],
    submitted: false
  })
  await expect(runRegulatoryPreparationDispatch({ admission })).resolves.toMatchObject({
    planned: { planned: 1 },
    recovery: { executed: true, results: [{ disposition: "submitted" }] }
  })
  expect(mocks.plan).toHaveBeenCalledWith(expect.anything(), expect.objectContaining(admission))
  expect(mocks.recover).toHaveBeenCalledWith(
    expect.anything(),
    { waveId: dispatch.waveId, limit: 10, execute: true },
    expect.any(Function)
  )
})

it.each([
  { dispatches: [] },
  { dispatches: [dispatch, dispatch] },
  { dispatches: Array(11).fill(dispatch) },
  { dispatches: [{ ...dispatch, limit: 26 }] }
])("rejects unbounded or duplicate waves before side effects", async (value) => {
  await expect(runRegulatoryPreparationDispatch(value)).rejects.toThrow(ZodError)
  expect(mocks.pool).not.toHaveBeenCalled()
})

it("requires pending-only selection for admission before opening the database", async () => {
  await expect(
    runRegulatoryPreparationDispatch({
      admission: {
        waveId: dispatch.waveId,
        source: "ecfr",
        model: dispatch.model,
        publishedBefore: "2026-09-15T00:00:00Z",
        pendingOnly: false,
        manifestAdmission
      }
    })
  ).rejects.toThrow(ZodError)
  expect(mocks.pool).not.toHaveBeenCalled()
})

it("submits using global idempotency across parent runs and a bounded pool", async () => {
  expect(await runRegulatoryPreparationDispatch({ dispatches: [dispatch] })).toMatchObject({ submitted: 1 })
  expect(mocks.key).toHaveBeenCalledWith("durable-key", { scope: "global" })
  expect(mocks.trigger).toHaveBeenCalledWith(
    "regulatory-passage-preparation",
    expect.objectContaining({ retryBlocked: false }),
    { idempotencyKey: "global-key", idempotencyKeyTTL: "7d" }
  )
  expect(mocks.pool).toHaveBeenCalledWith(expect.objectContaining({ max: 2 }))
  expect(mocks.pool).not.toHaveBeenCalledWith(expect.objectContaining({ statement_timeout: expect.anything() }))
  expect(mocks.end).toHaveBeenCalledOnce()
})

it("stops the wave on uncertainty and preserves the original failure", async () => {
  mocks.submit.mockRejectedValueOnce(new Error("uncertain"))
  await expect(
    runRegulatoryPreparationDispatch({
      dispatches: [dispatch, { ...dispatch, waveId: "00000000-0000-4000-8000-000000000003" }]
    })
  ).rejects.toThrow("uncertain")
  expect(mocks.submit).toHaveBeenCalledOnce()
  expect(mocks.register).toHaveBeenCalledTimes(2)
  expect(mocks.register.mock.invocationCallOrder[1]).toBeLessThan(mocks.submit.mock.invocationCallOrder[0]!)
  expect(mocks.end).toHaveBeenCalledOnce()
})

it("rejects the actual search database before recording intents", async () => {
  mocks.query.mockResolvedValueOnce({ rows: [{ name: "legislation_passage_search" }] })
  await expect(runRegulatoryPreparationDispatch({ dispatches: [dispatch] })).rejects.toThrow("canonical PostgreSQL")
  expect(mocks.submit).not.toHaveBeenCalled()
  expect(mocks.end).toHaveBeenCalledOnce()
})
