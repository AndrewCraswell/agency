import type { RunSummary } from "./model.ts"

/** Whether nobody has to review the run anymore, although nobody answered it. */
export const isOutdated = ({ outcome }: Pick<RunSummary, "outcome">): boolean =>
  outcome === "replaced" || outcome === "closed"
