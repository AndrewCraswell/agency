import { Button, Tooltip } from "@fluentui/react-components"
import { Checkmark20Regular, Copy20Regular } from "@fluentui/react-icons"
import { useClipboard } from "@mantine/hooks"
import type { DomainRecord } from "../../../../../../review/model.ts"
import { useRecordFactsStyles } from "./RecordFacts.styles.ts"

export interface RecordFactsProps {
  record: DomainRecord
}

export function RecordFacts({ record }: RecordFactsProps) {
  const classes = useRecordFactsStyles()

  return (
    <dl className={classes.facts}>
      <div className={classes.fact}>
        <dt className={classes.term}>Type</dt>
        <dd className={classes.value}>TXT</dd>
      </div>
      <CopiedFact term="Name" value={record.name} />
      <CopiedFact term="Value" value={record.value} />
    </dl>
  )
}

function CopiedFact({ term, value }: { term: string; value: string }) {
  const classes = useRecordFactsStyles()
  const clipboard = useClipboard()

  return (
    <div className={classes.fact}>
      <dt className={classes.term}>{term}</dt>
      <dd className={classes.value}>{value}</dd>
      <dd className={classes.copy}>
        <Tooltip content={clipboard.copied ? "Copied" : `Copy the ${term.toLowerCase()}`} relationship="label">
          <Button
            appearance="subtle"
            icon={clipboard.copied ? <Checkmark20Regular /> : <Copy20Regular />}
            onClick={() => clipboard.copy(value)}
          />
        </Tooltip>
      </dd>
    </div>
  )
}
