import { defineConfig } from "@better-apps/refracto"
import { containerRunner } from "@better-apps/refracto-container"

/** Refracto reviews the screens of its own command line. */
export default defineConfig({
  project: "@better-apps/refracto-cli",
  runner: containerRunner()
})
