import type { Piece } from "./pieces.ts"

/** The files of a finished Storybook that can be part of a story, with paths as in an address. */
export interface FinishedFiles {
  /** The page that every story opens in. */
  page: string
  files: readonly string[]
  /** The scripts and styles, by path. */
  texts: ReadonlyMap<string, string>
  /** The source files of the stories, as Storybook's own list names them. */
  storyFiles: ReadonlySet<string>
  hashFiles(this: void, files: readonly string[]): Promise<ReadonlyMap<string, string>>
}

/** A list that the page takes the current story from. */
export interface StoryList {
  storyFiles: readonly string[]
  /** The list with its lines, which are not in the piece with its name. A story can load any other one from it. */
  whole: Piece
}

/** A finished Storybook, taken apart. */
export interface FinishedStorybook {
  /** What every story starts with. */
  page: Piece
  /** What each story file adds to that. */
  storyFiles: ReadonlyMap<string, Piece>
  pieces: ReadonlyMap<string, Piece>
  /** When one module holds several independent stories, hash their shared code and each export separately. */
  splitStories?(
    this: void,
    file: string,
    names: ReadonlySet<string>,
    dependencies: Iterable<string>
  ): { module: string; shared: string; hashes: ReadonlyMap<string, string> } | null
  /**
   * Gets the pieces that nothing leads to. Returns what counts for every story, because one could use it all the same, or the
   * reason when such a piece means that the build isn't understood.
   */
  findForEveryStory(this: void, unusedNames: readonly string[]): { everyStory: readonly string[] } | { reason: string }
  /** The lists that a story can use, too, by the names of their pieces. */
  storyLists?: ReadonlyMap<string, StoryList>
  /** For a format in which the pieces are modules, and not files. */
  modules?: {
    /** The files that only hold modules, with the names of those. The modules count, and not the file. */
    byFile: ReadonlyMap<string, readonly string[]>
    /** Scripts that load modules on their own, such as those of web workers. Nothing says which modules they use. */
    otherStarts: readonly string[]
  }
}

/**
 * Takes apart a Storybook whose code is in one format. Returns null when it's in another one, and the reason when something
 * in it isn't certain. It never guesses, because a run can always capture every story instead.
 */
export type BuildReader = (build: FinishedFiles) => Promise<FinishedStorybook | { reason: string } | null>
