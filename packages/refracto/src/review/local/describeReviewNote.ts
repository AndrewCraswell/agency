import type { RunReview } from "../../contracts/runRecord.ts"
import type { Conversation, Person, Verdict } from "../model.ts"
import { describePerson } from "./describeRun.ts"

/** Shows the note that someone left with their review as the start of a conversation about the whole run. */
export function describeReviewNote(
  { reviewer, submittedAt, note }: RunReview,
  me: Person,
  verdict: Verdict
): Conversation[] {
  return note
    ? [
        {
          id: "review",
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
