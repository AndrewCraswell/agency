import { selectedBrowsers } from "../contracts/browserModes.ts"
import type { CaptureFarm, FarmSession } from "../contracts/captureFarm.ts"
import { readMachineProgram } from "../farm/machineProgram.ts"
import type { ResolvedConfig } from "./config.ts"

/** Asks the farm for machines, so that they can start while the Storybook is built. */
export async function startFarm(
  farm: CaptureFarm,
  { machines, targetMs, modes }: Pick<ResolvedConfig, "machines" | "targetMs" | "modes">,
  isPartial: boolean
): Promise<FarmSession> {
  return farm.open({ machines, targetMs, isPartial, program: await readMachineProgram(selectedBrowsers(modes)) })
}
