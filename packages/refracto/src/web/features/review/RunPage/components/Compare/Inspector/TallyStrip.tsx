import { Body1Strong } from "@fluentui/react-components"
import { Quiet } from "../../../../../../shared/components/Quiet/Quiet.tsx"
import { useTallyStripStyles } from "./TallyStrip.styles.ts"

export interface TallyStripProps {
  tallies: readonly {
    label: string
    value: string
    /** Left out for something that isn't a count of results. */
    color?: string
  }[]
}

/** What a check found, in numbers. */
export function TallyStrip({ tallies }: TallyStripProps) {
  const classes = useTallyStripStyles()

  return (
    <dl className={classes.strip}>
      {tallies.map(({ label, value, color }) => (
        <div key={label}>
          <dt className={classes.label}>
            {color && <span aria-hidden className={classes.color} style={{ background: color }} />}
            <Quiet isSmall>{label}</Quiet>
          </dt>
          <dd className={classes.value}>
            <Body1Strong>{value}</Body1Strong>
          </dd>
        </div>
      ))}
    </dl>
  )
}
