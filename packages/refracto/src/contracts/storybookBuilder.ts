/** Runs one of the project's installed binaries, such as `storybook`, and rejects if it fails. */
export type RunBinary = (binary: string, args: readonly string[]) => Promise<void>

/** What decides how each story of a finished Storybook looks. */
export interface StoryFingerprints {
  /** By story ID. Two builds that give a story the same fingerprint show it in exactly the same way. */
  stories: ReadonlyMap<string, string>
  /** Changes whenever something changes that every story loads. Each story's own fingerprint then changes too. */
  shared: string
  /** Whether a file of the build is already part of the fingerprints, or can't affect a story. */
  covers(this: void, file: string): boolean
  /**
   * Whether a story may ask for this file. When it asks for a built file that its fingerprint leaves out, such as one whose
   * address it puts together itself, a change to that file would go unnoticed.
   */
  expects(this: void, storyId: string, file: string): boolean
}

/** Produces a static Storybook. */
export interface StorybookBuilder {
  name: string
  /** Checked against the builder that Storybook records in the finished build. */
  builderPackages: readonly string[]
  build(request: { projectDir: string; outputDir: string; run: RunBinary }): Promise<void>
  /**
   * Fingerprints every story of a finished build, so that a run can leave out the ones that can't have changed. Returns
   * null unless it is certain what each story loads. Every story is captured then, and also without this method.
   */
  fingerprintStories?(this: void, buildDir: string): Promise<StoryFingerprints | null>
}
