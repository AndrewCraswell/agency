import { Button, Menu, MenuItem, MenuList, MenuPopover, MenuTrigger, Tooltip } from "@fluentui/react-components"
import {
  Alert20Regular,
  MoreHorizontal20Regular,
  PersonAvailable20Regular,
  PersonDelete20Regular,
  PersonQuestionMark20Regular
} from "@fluentui/react-icons"
import type { Reviewer } from "../../../../../review/model.ts"
import {
  useRemindReviewerMutation,
  useRemoveReviewersMutation,
  useSetReviewersMutation
} from "../../../api/reviewApi.ts"
import { useMe } from "../../../hooks/useMe.ts"
import { useNotify } from "../../../hooks/useNotify.tsx"
import { useSave } from "../../../hooks/useSave.ts"

export interface ReviewerMenuProps {
  runId: string
  reviewer: Reviewer
  hasFocus: boolean
  onMove: () => void
}

/** What people can do about someone who reviews a run. */
export function ReviewerMenu({ runId, reviewer, hasFocus, onMove }: ReviewerMenuProps) {
  const notify = useNotify()
  const save = useSave()
  const { isMe } = useMe()
  const [remindReviewer] = useRemindReviewerMutation()
  const [removeReviewers] = useRemoveReviewersMutation()
  const [setReviewers] = useSetReviewersMutation()
  const { person, state, isOptional } = reviewer
  const target = { runId, personId: person.id }
  const isOther = !isMe(person)

  async function handleRemind() {
    if (await save("The reminder wasn’t sent", () => remindReviewer(target).unwrap())) {
      notify({ title: "Reminder sent", body: `${person.name} gets it by email.` })
    }
  }

  function handleMove() {
    onMove()
    void save("The change wasn’t saved", () =>
      setReviewers({ runId, choice: { personIds: [person.id], isOptional: !isOptional } }).unwrap()
    )
  }

  return (
    <Menu positioning="below-end">
      <MenuTrigger disableButtonEnhancement>
        <Tooltip content={`More for ${isOther ? person.name : "you"}`} relationship="label">
          <Button
            ref={hasFocus ? focusOn : undefined}
            size="small"
            appearance="subtle"
            icon={<MoreHorizontal20Regular />}
            className="reviewer-menu"
          />
        </Tooltip>
      </MenuTrigger>
      <MenuPopover>
        <MenuList>
          {isOther && state === "waiting" && (
            <MenuItem icon={<Alert20Regular />} onClick={handleRemind}>
              Send a reminder
            </MenuItem>
          )}
          <MenuItem
            icon={isOptional ? <PersonAvailable20Regular /> : <PersonQuestionMark20Regular />}
            onClick={handleMove}
          >
            {isOptional ? "Make required" : "Make optional"}
          </MenuItem>
          {isOther && state === "waiting" && (
            <MenuItem
              icon={<PersonDelete20Regular />}
              onClick={() =>
                void save(`${person.name} wasn’t removed`, () =>
                  removeReviewers({ runId, personIds: [person.id] }).unwrap()
                )
              }
            >
              Remove
            </MenuItem>
          )}
        </MenuList>
      </MenuPopover>
    </Menu>
  )
}

function focusOn(button: HTMLButtonElement | null) {
  button?.focus()
}
