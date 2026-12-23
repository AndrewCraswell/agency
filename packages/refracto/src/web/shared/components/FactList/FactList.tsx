import { Body1 } from "@fluentui/react-components"
import { Quiet } from "../Quiet/Quiet.tsx"
import { useFactListStyles } from "./FactList.styles.ts"

export interface FactListProps {
  facts: readonly { term: string; value: string }[]
}

export function FactList({ facts }: FactListProps) {
  const classes = useFactListStyles()

  return (
    <dl className={classes.list}>
      {facts.map(({ term, value }) => (
        <div key={term} className={classes.fact}>
          <dt>
            <Quiet>{term}</Quiet>
          </dt>
          <dd className={classes.value}>
            <Body1>{value}</Body1>
          </dd>
        </div>
      ))}
    </dl>
  )
}
