import { it, expect } from "vite-plus/test"
import { createRun } from "../fixtures/results.ts"
import { combinedEnvironment } from "./combinedEnvironment.ts"
import { selectRenderer, verifyRenderer } from "./rendererManifest.ts"

it("matches the requested browsers to actual pixels and includes the immutable image digest", () => {
  const { environment } = createRun([])
  const firefox = { ...environment, id: "firefox-fingerprint", browser: "firefox" as const }

  const manifest = {
    rendererId: "fixed",
    digest: "sha256:" + "a".repeat(64),
    environment: combinedEnvironment([environment, firefox])
  }

  expect(selectRenderer(manifest, ["firefox"])).toEqual({
    environment: firefox,
    rendererId: "fixed " + manifest.digest
  })
  expect(selectRenderer(manifest, ["edge"])).toBeNull()
  expect(selectRenderer(manifest, ["chromium", "firefox"])?.environment).toEqual(manifest.environment)
  verifyRenderer(manifest, ["firefox"], { environment: firefox, rendererId: "fixed" })
  expect(() =>
    verifyRenderer(manifest, ["firefox"], { environment: { ...firefox, id: "other-pixels" }, rendererId: "fixed" })
  ).toThrow(/manifest/)
  expect(() => verifyRenderer(manifest, ["firefox"], { environment: firefox, rendererId: "new" })).toThrow(/manifest/)
})
