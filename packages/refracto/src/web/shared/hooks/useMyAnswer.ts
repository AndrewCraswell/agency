import type { RunSummary, Verdict } from "../../../review/model.ts"
import { useMe } from "./useMe.ts"

/** What this person submitted for a run, or null before they did. */
export function useMyAnswer({ reviewers }: Pick<RunSummary, "reviewers">): Verdict | null {
  const { isMe } = useMe()
  const state = reviewers.find(({ person }) => isMe(person))?.state

  return state && state !== "waiting" ? state : null
}
