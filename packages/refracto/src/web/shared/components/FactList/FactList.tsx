import { Body1 } from "@fluentui/react-components"
import { Quiet } from "../Quiet/Quiet.tsx"
import { useFactListStyles } from "./FactList.styles.ts"

export interface FactListProps {
  /** A fact without a value is left out. */
  facts: readonly { term: string; value: string | null }[]
}

export function FactList({ facts }: FactListProps) {
  const classes = useFactListStyles()

  return (
    <dl className={classes.list}>
      {facts.map(
        ({ term, value }) =>
          value !== null && (
            <div key={term} className={classes.fact}>
              <dt>
                <Quiet>{term}</Quiet>
              </dt>
              <dd className={classes.value}>
                <Body1>{value}</Body1>
              </dd>
            </div>
          )
      )}
    </dl>
  )
}
