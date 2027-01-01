// This package can't list the packages below as dependencies, because they depend on this one.
import { containerRunner } from "../refracto-container/src/containerRunner.ts"
import { defineConfig } from "./src/config.ts"
import { farmAt } from "./src/farm/farmAt.ts"

/** Where the dashboard and the farm keep this project. */
const PLACE = { organization: "betterapps", project: "refracto" }

/** Refracto reviews its own review app. */
export default defineConfig({
  project: "@better-apps/refracto",
  runner: containerRunner(),
  ...openFarm()
})

/** With the address of a farm, its machines capture instead of this computer. */
function openFarm() {
  const { REFRACTO_FARM: address, REFRACTO_FARM_KEY: key, REFRACTO_MACHINES: machines } = process.env

  return address
    ? { farm: farmAt({ address, key, sharedImages: true, ...PLACE }), ...(machines && { machines: Number(machines) }) }
    : {}
}
