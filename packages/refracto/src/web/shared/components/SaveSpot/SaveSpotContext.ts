import { createContext } from "react"

export interface SaveProblem {
  /** What wasn't saved, such as "Your reaction wasn’t saved". */
  title: string
  onRetry: () => void
}

/** Where to say that something wasn't saved, or null to say it in the corner. */
export const SaveSpotContext = createContext<((problem: SaveProblem) => void) | null>(null)
