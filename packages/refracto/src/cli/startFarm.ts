import type { CaptureFarm, FarmSession } from "../contracts/captureFarm.ts"
import { readMachineProgram } from "../farm/machineProgram.ts"
import type { ResolvedConfig } from "./config.ts"
import type { RunFlags } from "./runCommand.ts"

/** Asks the farm for machines, so that they can start while the Storybook is built. */
export async function startFarm(
  farm: CaptureFarm,
  { machines, project, targetMs }: Pick<ResolvedConfig, "machines" | "project" | "targetMs">,
  { onlyChanged = false }: Pick<RunFlags, "onlyChanged">
): Promise<FarmSession> {
  return farm.open({ project, machines, targetMs, isPartial: onlyChanged, program: await readMachineProgram() })
}
