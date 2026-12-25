import type { LogValue } from "@repo/legislation-core/observability/logger"

/** Raw tool input is retained until the observer's redaction step. */
export type TelemetryMetadata = Readonly<{
  input?: LogValue
  stage?: string
  durationMs?: number
  [attribute: string]: LogValue
}>

export type Telemetry = {
  observe<T>(name: string, metadata: TelemetryMetadata, operation: () => Promise<T>): Promise<T>
  reportFailure?(name: string, metadata: TelemetryMetadata, cause: unknown): void
  shutdown(): Promise<void>
}
