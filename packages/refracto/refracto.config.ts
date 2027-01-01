// This package can't list the packages below as dependencies, because they depend on this one.
import { containerRunner } from "../refracto-container/src/containerRunner.ts"
import { localFiles } from "./src/adapters/localFiles.ts"
import { imagesIn, runsIn } from "./src/adapters/objectStorage.ts"
import { projectFiles } from "./src/adapters/projectObjects.ts"
import { reviewPublisher } from "./src/adapters/reviewPublisher.ts"
import { defineConfig } from "./src/config.ts"
import { farmAt } from "./src/farm/farmAt.ts"

/** Where the dashboard and the farm keep this project. */
const PLACE = { organization: "betterapps", project: "refracto" }

/** Refracto reviews its own review app. */
export default defineConfig({
  project: "@better-apps/refracto",
  runner: containerRunner(),
  ...openFarm(),
  ...(await openCloud())
})

/** With the address of a farm, its machines capture instead of this computer. */
function openFarm() {
  const { REFRACTO_FARM: address, REFRACTO_FARM_KEY: key, REFRACTO_MACHINES: machines } = process.env

  return address
    ? { farm: farmAt({ address, key, sharedImages: true, ...PLACE }), ...(machines && { machines: Number(machines) }) }
    : {}
}

/** Only the workflow that saves runs for the dashboard has these keys. Everyone else keeps their runs to themselves. */
async function openCloud() {
  if (!process.env.R2_BUCKET) {
    return {}
  }

  const [{ r2FromEnvironment }, { storybooksIn }] = await Promise.all([
    import("../refracto-cloudflare/src/r2.ts"),
    import("../refracto-cloudflare/src/storybooksIn.ts")
  ])

  const { REFRACTO_PUBLISHER: address, REFRACTO_PUBLISH_KEY: key } = process.env
  const objects = projectFiles(r2FromEnvironment(process.env), PLACE)

  return {
    // A farm keeps the pictures itself. For the dashboard to find them, both need the same bucket.
    ...(!process.env.REFRACTO_FARM && { blobs: imagesIn(objects) }),
    records: {
      ...localFiles(),
      ...runsIn(objects),
      ...(address && key && reviewPublisher({ address, key, ...PLACE }))
    },
    storybooks: storybooksIn(objects, { takesForks: process.env.FORK_STORYBOOKS === "true" })
  }
}
