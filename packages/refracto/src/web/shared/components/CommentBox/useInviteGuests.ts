import { useInviteMutation } from "../../api/reviewApi.ts"
import { useSave } from "../../hooks/useSave.ts"
import { findGuests, type CommentDraft } from "./commentDraft.ts"

/** Sends the invites that someone chose while they were writing. Call it once the comment itself has arrived. */
export function useInviteGuests() {
  const save = useSave()
  const [invite] = useInviteMutation()

  return (draft: CommentDraft) => {
    for (const { name, email, isInvited } of findGuests(draft)) {
      if (isInvited && email) {
        void save(`${name} wasn’t invited`, () => invite({ email }).unwrap())
      }
    }
  }
}
