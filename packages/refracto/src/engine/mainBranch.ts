import type { RunRecord } from "../contracts/runRecord.ts"

const MAIN_BRANCHES = new Set(["main", "master"])

export function isOnMain({ branch }: Pick<RunRecord, "branch">): boolean {
  return MAIN_BRANCHES.has(branch)
}
