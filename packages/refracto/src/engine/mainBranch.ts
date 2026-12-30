import type { RunRecord } from "../contracts/runRecord.ts"

export const MAIN_BRANCHES: readonly string[] = ["main", "master"]

export function isOnMain({ branch }: Pick<RunRecord, "branch">): boolean {
  return MAIN_BRANCHES.includes(branch)
}
