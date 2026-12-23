import type { Reporter } from "./reporter.ts"

/** Knows one CI service. */
export interface CiProvider {
  name: string
  /** Whether this process runs there. */
  detect(environment: NodeJS.ProcessEnv): boolean
  /**
   * What is being tested. Git can't tell, because a CI service often checks out a temporary commit that isn't on any
   * branch.
   */
  readChange(environment: NodeJS.ProcessEnv): Promise<{ branch: string; commit: string }>
  /** Shows the result on the service's own page for the run. */
  reporter: Reporter
}
