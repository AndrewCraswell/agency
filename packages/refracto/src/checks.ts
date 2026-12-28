import { z } from "zod"

/** What a project's runs let pass. People change it in the review app, and it is committed next to the approved pictures. */
export const checksSchema = z.object({
  /** A change that covers a smaller share of the picture doesn't count, as a percentage. */
  ignoreBelowPercent: z.number().min(0).max(100),
  /** In how many of the last 50 runs a story has to be unstable before it counts as flaky. Null for never. */
  flakyAfterRuns: z.int().positive().nullable(),
  /** Whether new accessibility issues need a decision. */
  blocksNewIssues: z.boolean()
})

export type Checks = z.infer<typeof checksSchema>

/** What applies to a project that never changed anything. */
export const DEFAULT_CHECKS: Checks = { ignoreBelowPercent: 0, flakyAfterRuns: null, blocksNewIssues: true }

/** Where they are, from the project's folder. The folder with the approved pictures has nothing but those. */
export const CHECKS_FILE = ".refracto/settings.json"

/** Says which file someone has to repair. Trying again wouldn't help. */
export class ChecksFileError extends Error {
  constructor(source: string, cause: unknown) {
    super(`Refracto can’t read the settings in ${source}. Check the file for typing mistakes.`, { cause })
    this.name = "ChecksFileError"
  }
}

/** Reads the file, or takes what applies without one. `source` says where it is, for the person who has to repair it. */
export function parseChecks(content: string | null, source: string): Checks {
  if (content === null) {
    return DEFAULT_CHECKS
  }

  try {
    return { ...DEFAULT_CHECKS, ...checksSchema.partial().parse(JSON.parse(content)) }
  } catch (error) {
    throw new ChecksFileError(source, error)
  }
}

export function formatChecks({ ignoreBelowPercent, flakyAfterRuns, blocksNewIssues }: Checks): string {
  return `${JSON.stringify({ ignoreBelowPercent, flakyAfterRuns, blocksNewIssues }, null, 2)}\n`
}
