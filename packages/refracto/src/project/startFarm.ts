import { selectedBrowsers } from "../contracts/browserModes.ts"
import type { BrowserCounts, CaptureFarm, FarmSession } from "../contracts/captureFarm.ts"
import { readMachineProgram } from "../farm/machineProgram.ts"
import type { ResolvedConfig } from "./config.ts"

/** Opens the run and uploads the machines' program. */
export async function startFarm(
  farm: Pick<CaptureFarm, "open">,
  { machines, targetMs, modes }: Pick<ResolvedConfig, "machines" | "targetMs" | "modes">,
  isPartial: boolean,
  browserCounts: BrowserCounts
): Promise<FarmSession> {
  return farm.open({
    browserCounts,
    machines,
    targetMs,
    isPartial,
    program: await readMachineProgram(selectedBrowsers(modes).filter((browser) => browserCounts[browser] !== undefined))
  })
}
