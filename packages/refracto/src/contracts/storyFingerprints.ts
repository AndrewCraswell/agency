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

/** The fingerprints, or why nobody can be certain what each story loads. The reason follows the word "because". */
export type FingerprintResult = { fingerprints: StoryFingerprints } | { fingerprints: null; reason: string }
