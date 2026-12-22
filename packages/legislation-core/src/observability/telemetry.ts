/** Raw tool input is retained until the observer's redaction step. */
export type TelemetryMetadata = Readonly<{
  input?: unknown
  stage?: string
  durationMs?: number
  [attribute: string]: unknown
}>
export type Telemetry = {
  observe<T>(name: string, metadata: TelemetryMetadata, operation: () => Promise<T>): Promise<T>
  reportFailure?(name: string, metadata: TelemetryMetadata, cause: unknown): void
  shutdown(): Promise<void>
}
