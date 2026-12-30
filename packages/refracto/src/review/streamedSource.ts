import type { OwnDecisions, PictureSizes, RunRecord, StoryResult } from "../contracts/runRecord.ts"
import type { AccessibilityOverview, Change, ComponentSummary, RunDetails, StoryOutline } from "./model.ts"
import type { ReviewSource, SavedRun, Searchable } from "./source.ts"
import type { Listed, ListedByKey } from "./streamJson.ts"

export interface StreamedRun extends Omit<RunDetails, "changes"> {
  changes: Listed<Change>
}

export interface StreamedRecord extends Omit<RunRecord, "missingPictures" | "pictureSizes" | "results"> {
  results: Listed<StoryResult>
  missingPictures?: Listed<string> | undefined
  pictureSizes?: ListedByKey<PictureSizes[string]> | PictureSizes | undefined
}

export interface StreamedSavedRun extends Omit<SavedRun, "mine" | "run"> {
  run: StreamedRecord | null
  mine: ListedByKey<OwnDecisions> | SavedRun["mine"]
}

export interface StreamedSearchable extends Omit<Searchable, "components" | "stories"> {
  components: Listed<ComponentSummary>
  stories: Listed<StoryOutline>
}

/**
 * The same as a `ReviewSource`, except that long lists come one by one. A run can have more results than fit into memory, so
 * whatever is about all of them passes by on its way to the page.
 */
export interface StreamedSource extends Omit<
  ReviewSource,
  "listComponents" | "loadAccessibility" | "loadRun" | "loadSavedRun" | "loadSearchable"
> {
  loadRun(id: string): Promise<StreamedRun | null>
  loadSavedRun(id: string): Promise<StreamedSavedRun | null>
  listComponents(): Promise<Listed<ComponentSummary>>
  loadAccessibility(): Promise<AccessibilityOverview>
  loadSearchable(): Promise<StreamedSearchable>
}
