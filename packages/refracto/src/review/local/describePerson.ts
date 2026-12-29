import type { Author } from "../../contracts/runRecord.ts"
import type { Person } from "../model.ts"

/** Someone in a run whose address the one who is looking may not learn. Then it is empty, and no saved run has this. */
export interface HiddenAuthor extends Author {
  /** Tells them apart from everyone else. */
  hiddenAs: string
}

export function describePerson({ hiddenAs, name, email }: Author & Partial<HiddenAuthor>): Person {
  return { id: hiddenAs ?? (email || name), name, email: email || null }
}
