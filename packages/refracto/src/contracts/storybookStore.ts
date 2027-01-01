/** Keeps the built Storybook of each run, for a dashboard that shows them. */
export interface StorybookStore {
  name: string
  /**
   * Also keeps the Storybooks of forks. Their code comes from anyone, and could read every other Storybook at the same address.
   * So only turn this on when the dashboard gives each run an address of its own.
   */
  takesForks?: boolean
  /** When this fails halfway, the run has no Storybook. */
  save(runId: string, buildDir: string, pullRequest?: number): Promise<void | "superseded">
  /** Whether the run has a complete Storybook. */
  has(runId: string): Promise<boolean>
}
