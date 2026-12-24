/** Keeps the built Storybook of each run, for a dashboard that shows them. */
export interface StorybookStore {
  name: string
  /** When this fails halfway, the run has no Storybook. */
  save(runId: string, buildDir: string): Promise<void>
  /** Whether the run has a complete Storybook. */
  has(runId: string): Promise<boolean>
}
