import { WorkOS, type WorkOSOptions } from "@workos-inc/node"

const TIMEOUT_MS = 10_000

export interface ConnectWorkosOptions {
  clientId: string
  apiKey: string
  /** Another place that answers like WorkOS, for tests. */
  server?: Pick<WorkOSOptions, "apiHostname" | "https" | "port">
}

export function connectWorkos({ clientId, apiKey, server }: ConnectWorkosOptions): WorkOS {
  // Its own retries can wait for a minute, which is too long for someone who looks at an empty page.
  return new WorkOS({ ...server, apiKey, clientId, timeout: TIMEOUT_MS, maxRetries: 0 })
}
