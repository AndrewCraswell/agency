import { defineConfig } from "@playwright/test"
import { sandbox } from "./view.mjs"

export default defineConfig({
  testMatch: "visual.spec.mjs",
  outputDir: "results/visual",
  snapshotPathTemplate: "{testDir}/visual/{arg}{ext}",
  fullyParallel: true,
  workers: 2,
  timeout: 60_000,
  updateSnapshots: "none",
  use: {
    baseURL: sandbox,
    launchOptions: { executablePath: process.env.OUTSTAND_BROWSER }
  },
  expect: {
    toHaveScreenshot: { animations: "disabled", caret: "hide", maxDiffPixels: 100, threshold: 0.12, timeout: 8000 }
  }
})
