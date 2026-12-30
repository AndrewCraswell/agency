import type {
  Box,
  IgnoreReasons,
  ImageComparison,
  OwnDecisions,
  RunRecord,
  StoryDecisions,
  StoryResult,
  UnownedApprovals
} from "./runRecord.ts"

/**
 * Everything about a result that says what can be decided about it, and what was. For every decision, results of the same
 * kind are the same. A run has only a few kinds, however many results it has.
 */
export interface ResultKind {
  outcome: "changed" | "failed" | "new" | "removed" | "unchanged"
  /** The story's test failed, and not the story itself. */
  isTest?: true
  /** It fails like this on the main branch. */
  isKnown?: true
  /** The baselines say how it fails. */
  hasRecord?: true
  /** Nothing was ever approved for it, here or in an earlier environment. */
  isFirst?: true
  /** There is an approved picture. */
  hasBefore?: true
  /** The approved picture wasn't there when the run was saved. */
  isUncompared?: true
  /** It has accessibility issues that nobody can ignore. */
  isBlocked?: true
  /** How many rules it newly breaks, when someone can ignore that. */
  newIssues?: number
  isFlaky?: true
  decisions?: StoryResult["decisions"]
  heldApprovals?: NonNullable<StoryResult["heldApprovals"]>
  ignoreReasons?: IgnoreReasons
  /** What each person decided about it, by their account. */
  own?: Readonly<Record<string, OwnDecisions>>
  before?: KindBefore
}

/** What a review can bring back. */
export interface KindBefore {
  /** The number of the review. A later one makes this out of date. */
  review: number
  decisions?: StoryDecisions
  /** What the same person had decided before. */
  own?: OwnDecisions
  unowned?: UnownedApprovals[string]
}

/** Counts stories by what can be decided about them, and what was. */
export interface Tally {
  /** Each kind once. When people disagree about many stories, the same few kinds are together in many ways. */
  kinds: readonly ResultKind[]
  stories: readonly TalliedStories[]
}

/** How many stories have results of just these kinds. */
export type TalliedStories = readonly [
  /** Places in the list of kinds, in their order. */
  kinds: readonly number[],
  /** How many results there are of each. */
  results: readonly number[],
  stories: number
]

/** A picture in a list. Its mode says which color is behind it. */
export interface LinePicture {
  /** The hash of the image. */
  image: string
  mode: string
  /** Left out when the run doesn't know it. */
  size?: readonly [width: number, height: number]
  /** The part to show, when the rest of the picture is an empty page. */
  content?: Box
  /** Where the elements were that the story ignores. */
  ignored?: readonly Box[]
  /** The size of the page, when an ignored element made it larger than the picture. */
  page?: Readonly<Record<"height" | "width", number>>
}

/** What lists and searches show of a story that someone can look at. No decision changes it. */
export interface StoryLine {
  id: string
  /** The name of the story. */
  name: string
  component: string
  /** The component's group. */
  group: string
  /** The picture that stands for the story. Only a flaky mark can change which one that is. */
  picture: LinePicture | null
  /** How much changed. A list shows the largest changes first. */
  size: number
  /** The issues that are new until someone ignores them, each with the modes that have it. */
  newIssues?: Readonly<Record<string, readonly string[]>>
  /** The rules that the story already broke before. */
  knownIssues?: readonly string[]
}

/** A component in a list of a whole run. */
export interface ComponentLine {
  id: string
  name: string
  stories: number
}

/** A component of a project's first pictures. */
export interface FirstComponentLine extends Omit<ComponentLine, "id"> {
  group: string
  /** The story to open. */
  storyId: string
  /** The picture of that story. */
  picture: LinePicture | null
}

/** How stories that were approved in an earlier environment compare with how they look in this one. */
export interface EnvironmentChange extends Readonly<Record<ImageComparison["status"], number>> {
  /** The versions of the earlier browsers. */
  versions: readonly string[]
}

/** Many stories in one line each. */
export interface LinePage {
  /** All kinds of results that these stories have. */
  kinds: readonly ResultKind[]
  lines: readonly SavedLine[]
}

export interface SavedLine extends StoryLine {
  /** Each mode with the place of its kind in the page's `kinds`. */
  shots: readonly (readonly [mode: string, kind: number])[]
}

/** What a run knows about all of its stories without reading them. */
export interface RunSums {
  /** Names the lines as they are now. A decision that changes one of them gives them another name. */
  version: string
  /** Counts the stories that have a line. */
  stories: Tally
  environmentChange: EnvironmentChange
  /** How many components a project's first pictures have. Null for any other run. */
  firstComponentCount: number | null
  /** How many components have stories that this run took from an earlier one, and the commit of that one. */
  notCaptured: { since: string; count: number } | null
}

/** Reads the part of a list from its item at `from` to the one before `to`. */
export interface LineRange {
  from: number
  to: number
}

/**
 * One line for each story that someone can decide about, in the order of the results. A list, a count, or a search reads
 * these and not the results.
 */
export interface RunLines {
  readSums(this: void): Promise<RunSums>
  /**
   * Reads the pages with some of the stories that `count` finds in a tally. `start` says how many of those come before the
   * page. It skips the pages that have none of them.
   */
  readPages(
    this: void,
    count: (tally: Tally) => number,
    range?: LineRange
  ): AsyncIterable<{ start: number; page: LinePage }>
  /** Reads the pages that have changed since this version, as they were and as they are. Null when that one is gone. */
  readChangesSince(this: void, version: string): Promise<AsyncIterable<{ before: LinePage; after: LinePage }> | null>
  /** Reads the components of a project's first pictures by name. */
  readFirstComponents(this: void, range: LineRange): Promise<readonly FirstComponentLine[]>
  /** Reads the components with stories that this run took from an earlier one by name. */
  readNotCaptured(this: void, range: LineRange): Promise<readonly ComponentLine[]>
  /** Makes a slice of the run with one result for each kind, which stands for all others of that kind. */
  toStandIns(this: void, kinds: readonly ResultKind[]): RunRecord
}
