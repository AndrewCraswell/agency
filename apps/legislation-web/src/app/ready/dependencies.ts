import type { JsonFields } from "@repo/legislation-core/input"
import { getNextLegislationReadiness } from "../../modules/legislation/runtime/runtime"

export type ReadinessLogger = Readonly<{
  error: (message: string, context?: Readonly<JsonFields>) => void
  warn: (message: string, context?: Readonly<JsonFields>) => void
}>

export type ReadinessDependencies = Readonly<{
  isReady: () => boolean | Promise<boolean>
  logger: ReadinessLogger
  readinessDetails: () => Readonly<JsonFields>
}>

export function getReadinessDependencies(): ReadinessDependencies {
  const readiness = getNextLegislationReadiness()

  return {
    isReady: async () => await readiness.check(),
    logger: consoleLogger,
    readinessDetails: () => readiness.details()
  }
}

const consoleLogger: ReadinessLogger = {
  error: (message, context) => console.error(message, context),
  warn: (message, context) => console.warn(message, context)
}
