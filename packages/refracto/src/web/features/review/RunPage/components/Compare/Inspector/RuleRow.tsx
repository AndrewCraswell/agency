import { Body1Strong, Text } from "@fluentui/react-components"
import type { ReactElement } from "react"
import type { Standard } from "../../../../../../../review/model.ts"
import { Quiet } from "../../../../../../shared/components/Quiet/Quiet.tsx"
import { useRuleRowStyles } from "./RuleRow.styles.ts"
import { StandardTags } from "./StandardTags.tsx"

export interface RuleRowProps {
  icon: ReactElement
  title: string
  rule: string
  standard: Standard | null
  /** Something to add about this story, such as how many elements the rule looked at. */
  note?: string | null
}

/** One accessibility rule, and what it found in this story. */
export function RuleRow({ icon, title, rule, standard, note }: RuleRowProps) {
  const classes = useRuleRowStyles()

  return (
    <li className={classes.row}>
      <span className={classes.icon}>{icon}</span>
      <span className={classes.words}>
        <Body1Strong>{title}</Body1Strong>
        <Text font="monospace" size={200} className={classes.rule}>
          {rule}
        </Text>
        <span className={classes.facts}>
          {standard && <StandardTags {...standard} />}
          {note && <Quiet isSmall>{note}</Quiet>}
        </span>
      </span>
    </li>
  )
}
