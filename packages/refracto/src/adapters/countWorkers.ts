import { availableParallelism } from "node:os"

/**
 * How many stories a runner captures at once by default. A build machine has nothing else to do, so it uses every thread.
 * On someone's own computer, half of them stay free.
 */
export function countWorkers(threads = availableParallelism(), environment = process.env): number {
  // Azure Pipelines sets only its own variable.
  const isBuildMachine = Boolean(environment["CI"] || environment["TF_BUILD"])

  return isBuildMachine ? threads : Math.max(1, Math.floor(threads / 2))
}
