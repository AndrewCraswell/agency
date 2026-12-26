import type { CaptureFarm, FarmSession } from "../contracts/captureFarm.ts"
import { readStories } from "../engine/storybookBuild.ts"
import { readMachineProgram } from "../farm/machineProgram.ts"
import type { ResolvedConfig } from "./config.ts"

/** A machine needs about as long to start as it needs for this many screenshots, so fewer would mostly be waiting. */
const SCREENSHOTS_PER_MACHINE = 12

/**
 * Asks the farm for machines. When the Storybook isn't built yet, the last run tells how many it takes, so that they start
 * during the build.
 */
export async function startFarm(
  farm: CaptureFarm,
  { machines: most, modes, project, records }: Pick<ResolvedConfig, "machines" | "modes" | "project" | "records">,
  buildDir: string | undefined
): Promise<FarmSession> {
  const [program, screenshots] = await Promise.all([
    readMachineProgram(),
    buildDir
      ? readStories(buildDir).then((stories) => stories.length * Object.keys(modes).length)
      : records.listRuns(1).then(([last]) => last?.results.length ?? Infinity)
  ])

  const machines = Math.max(1, Math.min(most, Math.ceil(screenshots / SCREENSHOTS_PER_MACHINE)))

  return farm.open({ project, machines, program })
}
