import { Button, Skeleton } from "@fluentui/react-components"
import { uniq } from "es-toolkit"
import { useState } from "react"
import { plural } from "../../../../../plural.ts"
import type { ProjectUsage } from "../../../../../review/model.ts"
import { InlineMessage } from "../../../../shared/components/InlineMessage/InlineMessage.tsx"
import { Quiet } from "../../../../shared/components/Quiet/Quiet.tsx"
import { SkeletonLine } from "../../../../shared/components/skeletons/SkeletonLine.tsx"
import { comparePrices, type Usage } from "../prices/estimatePrices.ts"
import { useSetupChoice } from "../useSetupChoice.ts"
import { AdjustDialog } from "./AdjustDialog.tsx"
import { useEstimateStyles } from "./Estimate.styles.ts"
import { PriceCalculation } from "./PriceCalculation.tsx"

export interface EstimateProps {
  /** Null while it loads, and when the repository's service didn't answer. */
  known: ProjectUsage | null
  /** Null as long as a number is missing. */
  usage: Usage | null
  isLoading: boolean
  hasFailed: boolean
}

/** Explains the price of Refracto's machines: which month it is for, which plan that takes, and the calculation. */
export function Estimate({ known, usage, isLoading, hasFailed }: EstimateProps) {
  const classes = useEstimateStyles()
  const { place, changedUsage } = useSetupChoice()
  const [isAdjusting, setIsAdjusting] = useState(false)
  const adjust = () => setIsAdjusting(true)
  const comparison = usage && comparePrices(usage)
  const isAssumed = known?.pushes === 0 && changedUsage.runs === null

  return (
    <>
      {isLoading && (
        <Skeleton aria-label="Estimating the price">
          <SkeletonLine width="280px" height={16} />
        </Skeleton>
      )}
      {!isLoading && !usage && place === "refracto" && (
        <InlineMessage intent={hasFailed ? "warning" : "info"} action={{ label: "Enter numbers", onClick: adjust }}>
          {hasFailed ? "GitHub didn’t answer, so there’s no estimate." : "Refracto couldn’t count the stories."}
        </InlineMessage>
      )}
      {usage && comparison && (
        <>
          <div className={classes.line}>
            <Quiet>
              {isAssumed
                ? `No pushes yet, so this is for ${plural(usage.runs, "run")} a month`
                : `About ${plural(usage.runs, "run")} a month, ${plural(usage.stories, "story", "stories")} each`}
              {`, on Refracto’s ${uniq([comparison.usual.refracto.plan.name, comparison.all.refracto.plan.name]).join(" or ")} plan`}
            </Quiet>
            <Button appearance="subtle" onClick={adjust}>
              Adjust
            </Button>
          </div>
          <PriceCalculation usage={usage} comparison={comparison} isPublic={known?.isPublic ?? false} />
        </>
      )}
      {isAdjusting && <AdjustDialog known={known} usage={usage} onClose={() => setIsAdjusting(false)} />}
    </>
  )
}
