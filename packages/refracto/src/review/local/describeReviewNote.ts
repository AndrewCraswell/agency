import type { RunReview } from "../../contracts/runRecord.ts"
import type { Conversation, Person, Verdict } from "../model.ts"
import { describePerson } from "./describePerson.ts"

/** Shows the note that someone left with their review as the start of a conversation about the whole run. */
export function describeReviewNote(
  { reviewer, submittedAt, note }: RunReview,
  { id, me, verdict }: { id: string; me: Person; verdict: Verdict | null }
): Conversation[] {
  return note
    ? [
        {
          id,
          place: null,
          messages: [
            {
              id: "note",
              author: reviewer ? describePerson(reviewer) : me,
              createdAt: submittedAt,
              text: note,
              mentions: [],
              pictures: [],
              reactions: [],
              isEdited: false,
              isDeleted: false,
              isNew: false,
              isEmailed: false
            }
          ],
          isUnread: false,
          isBlocking: false,
          isPartMissing: false,
          oldPicture: null,
          resolved: null,
          verdict
        }
      ]
    : []
}
