import { Avatar, Body1Strong } from "@fluentui/react-components"
import type { ReviewRule } from "../../../../../../review/model.ts"
import { AvatarStack } from "../../../../../shared/components/AvatarStack/AvatarStack.tsx"
import { Quiet } from "../../../../../shared/components/Quiet/Quiet.tsx"
import { RuleAvatar } from "./RuleAvatar.tsx"
import { RuleMenu } from "./RuleMenu.tsx"
import { useRuleRowStyles } from "./RuleRow.styles.ts"
import { labelCondition, nameReviewer } from "./rules.ts"

export interface RuleRowProps {
  rule: ReviewRule
  hasFocus: boolean
  onMove: () => void
  onEdit: () => void
}

export function RuleRow({ rule, hasFocus, onMove, onEdit }: RuleRowProps) {
  const classes = useRuleRowStyles()
  const { reviewer, condition } = rule

  return (
    <li className={classes.row}>
      {reviewer.kind === "person" ? (
        <Avatar aria-hidden name={reviewer.person.name} size={40} color="colorful" />
      ) : (
        <RuleAvatar kind={reviewer.kind} />
      )}
      <div className={classes.details}>
        <span className={classes.words}>
          <Body1Strong>{nameReviewer(rule)}</Body1Strong>
          <Quiet>{reviewer.kind === "added" ? "For a second opinion" : labelCondition(condition)}</Quiet>
        </span>
        {reviewer.kind === "owners" && <AvatarStack people={reviewer.people} size={28} />}
        {reviewer.kind === "group" && (
          <AvatarStack people={reviewer.group.members} count={reviewer.group.memberCount} size={28} />
        )}
      </div>
      <RuleMenu rule={rule} hasFocus={hasFocus} onMove={onMove} onEdit={onEdit} />
    </li>
  )
}
