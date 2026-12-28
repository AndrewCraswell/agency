import { Card, mergeClasses, Skeleton } from "@fluentui/react-components"
import { range } from "es-toolkit"
import { ProjectHeaderSkeleton } from "../../../../shared/components/ProjectHeader/ProjectHeader.tsx"
import { SkeletonLine } from "../../../../shared/components/skeletons/SkeletonLine.tsx"
import { useLastStepsPageStyles } from "../LastStepsPage.styles.ts"
import { useStepStyles } from "./Step.styles.ts"
import { useStepListStyles } from "./StepList.styles.ts"

export const BACK_TO_RUNS = { to: "/runs", label: "Back to runs" } as const

const STEPS = 4

export function LastStepsSkeleton() {
  const page = useLastStepsPageStyles()
  const list = useStepListStyles()
  const step = useStepStyles()

  return (
    <>
      <ProjectHeaderSkeleton back={BACK_TO_RUNS} />
      <div className={page.page}>
        <Skeleton aria-label="Loading the last steps" className={list.section}>
          <SkeletonLine width="160px" height={28} />
          <div className={list.list}>
            {range(STEPS).map((index) => (
              <Card key={index} orientation="horizontal" className={step.card}>
                <SkeletonLine width="40px" height={40} />
                <span className={mergeClasses(step.words, step.loadingWords)}>
                  <SkeletonLine width="180px" />
                  <SkeletonLine width="240px" height={12} />
                </span>
              </Card>
            ))}
          </div>
        </Skeleton>
      </div>
    </>
  )
}
