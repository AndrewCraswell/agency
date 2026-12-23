import { Avatar, Body1 } from "@fluentui/react-components"
import type { Person } from "../../../../review/model.ts"
import { useMe } from "../../hooks/useMe.ts"
import { usePersonLabelStyles } from "./PersonLabel.styles.ts"

export interface PersonLabelProps {
  person: Person
}

export function PersonLabel({ person }: PersonLabelProps) {
  const classes = usePersonLabelStyles()
  const { nameOf } = useMe()

  return (
    <span className={classes.label}>
      <Avatar name={person.name} size={28} color="colorful" aria-hidden />
      <Body1 wrap={false}>{nameOf(person)}</Body1>
    </span>
  )
}
