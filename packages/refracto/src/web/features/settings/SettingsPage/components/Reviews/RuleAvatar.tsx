import { Avatar } from "@fluentui/react-components"
import { PersonAdd20Regular, PersonStar20Regular } from "@fluentui/react-icons"
import type { RuleReviewer } from "../../../../../../review/model.ts"
import { GroupAvatar } from "../../../../../shared/components/GroupAvatar/GroupAvatar.tsx"
import { useRuleAvatarStyles } from "./RuleAvatar.styles.ts"

export interface RuleAvatarProps {
  kind: Exclude<RuleReviewer["kind"], "person">
}

/** Stands for the people of a rule that doesn't name one person. */
export function RuleAvatar({ kind }: RuleAvatarProps) {
  const classes = useRuleAvatarStyles()

  return kind === "group" ? (
    <GroupAvatar size={40} />
  ) : (
    <Avatar
      aria-hidden
      size={40}
      icon={{
        className: classes.icon,
        children: kind === "owners" ? <PersonStar20Regular /> : <PersonAdd20Regular />
      }}
    />
  )
}
