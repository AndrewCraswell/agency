import { defineConfig } from "@better-apps/refracto"
import { containerRunner } from "@better-apps/refracto-container"
import { localFiles } from "@better-apps/refracto/adapters/localFiles"
import { imagesIn, runsIn } from "@better-apps/refracto/adapters/objectStorage"
import { projectObjects } from "@better-apps/refracto/adapters/projectObjects"
import { findProjectId } from "@better-apps/refracto/reviewAddress"

/** Refracto reviews the screens of its own command line. */
export default defineConfig({
  project: "@better-apps/refracto-cli",
  runner: containerRunner(),
  ...(await openCloud())
})

/** Only the workflow that saves runs for the dashboard has these keys. Everyone else keeps their runs to themselves. */
async function openCloud() {
  if (!process.env.R2_BUCKET) {
    return {}
  }

  // The dashboard chose the project's ID, and its address has it.
  const project = findProjectId(process.env.REFRACTO_ADDRESS ?? "")

  if (project === null) {
    throw new Error("REFRACTO_ADDRESS has to end with the project, such as `/projects/<id>`.")
  }

  // This package can't list these as dependencies, because nobody else needs them for the command.
  const [{ r2FromEnvironment }, { storybooksIn }] = await Promise.all([
    import("../refracto-cloudflare/src/r2.ts"),
    import("../refracto-cloudflare/src/storybooksIn.ts")
  ])

  const objects = projectObjects(r2FromEnvironment(process.env), { organization: "betterapps", project })

  return {
    blobs: imagesIn(objects),
    records: { ...localFiles(), ...runsIn(objects) },
    storybooks: storybooksIn(objects, { takesForks: process.env.FORK_STORYBOOKS === "true" })
  }
}
