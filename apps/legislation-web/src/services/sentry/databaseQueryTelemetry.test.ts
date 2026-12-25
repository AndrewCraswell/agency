import { captureException, startSpan } from "@sentry/core"
import pg from "pg"
import { afterEach, expect, it, vi } from "vite-plus/test"
import { createDatabaseQueryObserver } from "./databaseQueryTelemetry"

vi.mock("@sentry/core", async (importOriginal) => ({
  captureException: vi.fn<typeof captureException>(),
  startSpan: vi.fn<typeof startSpan>((await importOriginal<typeof import("@sentry/core")>()).startSpan)
}))

afterEach(() => {
  vi.clearAllMocks()
})

it("records a stable query identity and bounded pool measurements", async () => {
  const pool = new pg.Pool({ max: 5 })
  vi.spyOn(pool, "idleCount", "get").mockReturnValue(2)
  vi.spyOn(pool, "totalCount", "get").mockReturnValue(3)
  vi.spyOn(pool, "waitingCount", "get").mockReturnValue(1)

  const observe = createDatabaseQueryObserver({ canonical: pool })

  await expect(
    observe({ name: "supporting_material.search.semantic", pool: "canonical", revision: 1 }, async () => ({
      rows: ["first", "second"]
    }))
  ).resolves.toEqual({ rows: ["first", "second"] })

  expect(startSpan).toHaveBeenCalledWith(
    expect.objectContaining({
      name: "supporting_material.search.semantic",
      op: "db.query",
      attributes: expect.objectContaining({
        "db.pool.name": "canonical",
        "db.pool.saturation": 0.2,
        "db.pool.waiting": 1,
        "db.query.name": "supporting_material.search.semantic",
        "db.query.revision": 1
      })
    }),
    expect.any(Function)
  )
})
