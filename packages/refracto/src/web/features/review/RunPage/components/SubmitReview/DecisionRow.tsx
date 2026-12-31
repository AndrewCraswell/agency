import { Body1Strong, Button } from "@fluentui/react-components"
import { uniq } from "es-toolkit"
import type { RunDetails, Verdict } from "../../../../../../review/model.ts"
import { sizeOf, type Screenshot } from "../../../../../../review/verdicts.ts"
import { Quiet } from "../../../../../shared/components/Quiet/Quiet.tsx"
import { StatusIcon, type Status } from "../../../../../shared/components/StatusIcon/StatusIcon.tsx"
import { formatNumber } from "../../../../../shared/format.ts"
import { joinNames } from "../../../../../shared/names.ts"
import { groupByComponent, MOST_SINGLE_CHANGES } from "../../../changeGroups.ts"
import { ComponentPictures } from "../ComponentPictures.tsx"
import { useDecisionRowStyles } from "./DecisionRow.styles.ts"

export interface DecisionRowProps {
  run: RunDetails
  total?: number | undefined
  decision: Verdict | "flaky"
  screenshots: readonly Screenshot[]
  /** Shows each of them, when there are too many for one line. */
  onShowAll?: () => void
}

const STATUS: Record<DecisionRowProps["decision"], Status> = { approved: "passed", rejected: "failed", flaky: "flaky" }
const MOST_PICTURES = 4

/** How many screenshots got one decision, with one picture for each component. */
export function DecisionRow({ run, decision, screenshots, onShowAll, total }: DecisionRowProps) {
  const classes = useDecisionRowStyles()
  const changes = uniq(screenshots.map(({ change }) => change))
  const count = total ?? sizeOf(screenshots)
  const components = groupByComponent(changes)
  const isLong = count > sizeOf(screenshots) || changes.length > MOST_SINGLE_CHANGES
  const isEverything = count === run.counts.changed && count > 1

  if (count === 0) {
    return null
  }

  return (
    <div className={classes.row}>
      <StatusIcon status={STATUS[decision]} />
      <span className={classes.words}>
        <Body1Strong>
          {isEverything ? "All" : formatNumber(count)} {decision}
        </Body1Strong>
        <Quiet isSmall>{joinNames(components.map(({ title }) => title))}</Quiet>
      </span>
      <span className={classes.pictures}>
        <ComponentPictures changes={changes} width={56} height={42} most={isLong ? MOST_PICTURES - 1 : MOST_PICTURES} />
      </span>
      {isLong && onShowAll && (
        <Button size="small" onClick={onShowAll}>
          See all
        </Button>
      )}
    </div>
  )
}
