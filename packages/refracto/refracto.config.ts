// This package can't list the packages below as dependencies, because they depend on this one.
import { containerRunner } from "../refracto-container/src/containerRunner.ts"
import { localFiles } from "./src/adapters/localFiles.ts"
import { imagesIn, runsIn } from "./src/adapters/objectStorage.ts"
import { defineConfig } from "./src/config.ts"

/** The dashboard keeps this project's runs under this name. */
const PROJECT = "@better-apps/refracto"

/** Refracto reviews its own review app. */
export default defineConfig({
  project: PROJECT,
  runner: containerRunner(),
  ...(await openCloud())
})

/** Only the workflow that saves runs for the dashboard has these keys. Everyone else keeps their runs to themselves. */
async function openCloud() {
  if (!process.env.R2_BUCKET) {
    return {}
  }

  const [{ r2FromEnvironment }, { storybooksIn }] = await Promise.all([
    import("../refracto-cloudflare/src/r2.ts"),
    import("../refracto-cloudflare/src/storybooksIn.ts")
  ])

  const objects = r2FromEnvironment(process.env)

  return {
    blobs: imagesIn(objects),
    records: { ...localFiles(), ...runsIn(objects, PROJECT) },
    storybooks: storybooksIn(objects, PROJECT, { takesForks: process.env.FORK_STORYBOOKS === "true" })
  }
}
