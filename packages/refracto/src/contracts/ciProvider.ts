import type { Reporter } from "./reporter.ts"

/** Shows a server which repository a run belongs to. */
export interface RunProof {
  value: string
  /** How long it can be used, counted from when it was asked for. */
  validMs: number
}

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
  /**
   * Returns a proof that only the server at `audience` accepts. Rejects when the service doesn't give one to this job, and
   * says what to change.
   */
  requestProof(audience: string, environment: NodeJS.ProcessEnv): Promise<RunProof>
  /** Shows the result on the service's own page for the run. */
  reporter: Reporter
}
