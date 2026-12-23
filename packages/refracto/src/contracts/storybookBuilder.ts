/** Runs one of the project's installed binaries, such as `storybook`, and rejects if it fails. */
export type RunBinary = (binary: string, args: readonly string[]) => Promise<void>

/** Produces a static Storybook. */
export interface StorybookBuilder {
  name: string
  /** Checked against the builder that Storybook records in the finished build. */
  builderPackages: readonly string[]
  build(request: { projectDir: string; outputDir: string; run: RunBinary }): Promise<void>
}
