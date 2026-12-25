import type { StoryTrace } from "../engine/storyTrace.ts"

/** What a story loaded that needed nothing but its own page. */
export const NOTHING_LOADED: StoryTrace = { files: [], externalHosts: [], unreachableHosts: [], externalAnswers: {} }
