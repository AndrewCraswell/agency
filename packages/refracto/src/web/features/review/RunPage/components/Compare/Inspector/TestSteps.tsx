import { Body1, Body1Strong, mergeClasses } from "@fluentui/react-components"
import { SubtractCircle20Regular } from "@fluentui/react-icons"
import { plural } from "../../../../../../../plural.ts"
import type { TestDetails, TestStep } from "../../../../../../../review/model.ts"
import { Quiet } from "../../../../../../shared/components/Quiet/Quiet.tsx"
import { StatusIcon } from "../../../../../../shared/components/StatusIcon/StatusIcon.tsx"
import { capitalize, formatDuration } from "../../../../../../shared/format.ts"
import { findFailedStep } from "../testResults.ts"
import { useTestStepsStyles } from "./TestSteps.styles.ts"

export type TestStepsProps = Pick<TestDetails, "leftOutCount" | "renderMs" | "steps">

const STEP_INDENT = 20
const DEEPEST_INDENT = 4

/** What the test did, in the order it ran. The step that stopped it stands out. Two steps can have the same name. */
export function TestSteps({ leftOutCount, renderMs, steps }: TestStepsProps) {
  const classes = useTestStepsStyles()
  const failedStep = findFailedStep(steps)

  return (
    <ol aria-label="Steps" className={classes.list}>
      {renderMs !== null && <Step label="Render" status="passed" durationMs={renderMs} depth={0} />}
      {leftOutCount > 0 && (
        <li className={classes.leftOut}>
          <Quiet>{plural(leftOutCount, "earlier step")} passed</Quiet>
        </li>
      )}
      {steps.map((step, index) => (
        <Step key={index} isCurrent={step === failedStep} {...step} />
      ))}
    </ol>
  )
}

function Step({ label, status, durationMs, depth, isCurrent = false }: TestStep & { isCurrent?: boolean }) {
  const classes = useTestStepsStyles()
  const Label = isCurrent ? Body1Strong : Body1

  return (
    <li
      aria-current={isCurrent ? "step" : undefined}
      className={mergeClasses(classes.step, isCurrent && classes.current, status === "skipped" && classes.skipped)}
    >
      <span className={classes.icon} style={{ marginLeft: Math.min(depth, DEEPEST_INDENT) * STEP_INDENT }}>
        {status === "skipped" ? (
          <SubtractCircle20Regular title="Skipped" />
        ) : (
          <StatusIcon status={status} aria-label={capitalize(status)} />
        )}
      </span>
      <Label className={classes.label}>{label}</Label>
      {durationMs !== null && <Quiet isSmall>{formatDuration(durationMs)}</Quiet>}
    </li>
  )
}
