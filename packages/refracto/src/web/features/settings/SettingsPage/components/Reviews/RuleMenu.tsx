import { Button, Menu, MenuItem, MenuList, MenuPopover, MenuTrigger, Tooltip } from "@fluentui/react-components"
import {
  Delete20Regular,
  Edit20Regular,
  MoreHorizontal20Regular,
  PersonAvailable20Regular,
  PersonQuestionMark20Regular
} from "@fluentui/react-icons"
import type { ReviewRule } from "../../../../../../review/model.ts"
import { useRemoveReviewRuleMutation, useUpdateReviewRuleMutation } from "../../../../../shared/api/reviewApi.ts"
import { useSave } from "../../../../../shared/hooks/useSave.ts"
import { nameReviewer } from "./rules.ts"

export interface RuleMenuProps {
  rule: ReviewRule
  hasFocus: boolean
  onMove: () => void
  onEdit: () => void
}

/** What people can do about a rule. The two that every team has can't be removed. */
export function RuleMenu({ rule, hasFocus, onMove, onEdit }: RuleMenuProps) {
  const save = useSave()
  const [updateRule] = useUpdateReviewRuleMutation()
  const [removeRule] = useRemoveReviewRuleMutation()
  const { id, reviewer, isOptional } = rule
  const isOwn = reviewer.kind === "group" || reviewer.kind === "person"

  function handleMove() {
    onMove()
    void save("The change wasn’t saved", () => updateRule({ id, change: { isOptional: !isOptional } }).unwrap())
  }

  return (
    <Menu positioning="below-end">
      <MenuTrigger disableButtonEnhancement>
        <Tooltip content={`More for ${nameReviewer(rule)}`} relationship="label">
          <Button
            ref={hasFocus ? focusOn : undefined}
            size="small"
            appearance="subtle"
            icon={<MoreHorizontal20Regular />}
          />
        </Tooltip>
      </MenuTrigger>
      <MenuPopover>
        <MenuList>
          {isOwn && (
            <MenuItem icon={<Edit20Regular />} onClick={onEdit}>
              Change
            </MenuItem>
          )}
          <MenuItem
            icon={isOptional ? <PersonAvailable20Regular /> : <PersonQuestionMark20Regular />}
            onClick={handleMove}
          >
            {isOptional ? "Make required" : "Make optional"}
          </MenuItem>
          {isOwn && (
            <MenuItem
              icon={<Delete20Regular />}
              onClick={() => void save("The rule wasn’t removed", () => removeRule(id).unwrap())}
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
