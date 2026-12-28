import { Body1, Body1Strong, Caption1, mergeClasses, Spinner, tokens } from "@fluentui/react-components"
import { Circle20Regular } from "@fluentui/react-icons"
import type { FirstRun, FirstRunStep } from "../../../../../review/model.ts"
import { StatusIcon } from "../../../../shared/components/StatusIcon/StatusIcon.tsx"
import { describeSteps, type StepState } from "../FirstRunPage.utils.ts"
import { useFirstRunStepsStyles } from "./FirstRunSteps.styles.ts"

const NAMES: Record<FirstRunStep, { todo: string; done: string }> = {
  pullRequest: { todo: "Open the pull request", done: "Pull request opened" },
  storybook: { todo: "Build Storybook", done: "Storybook built" },
  stories: { todo: "Find stories", done: "Stories found" },
  pictures: { todo: "Take pictures", done: "Pictures taken" }
}

export function FirstRunSteps({ run }: { run: FirstRun }) {
  const classes = useFirstRunStepsStyles()

  return (
    <ol className={classes.steps} data-part="steps">
      {describeSteps(run).map(({ step, state, detail }) => {
        const isCurrent = state === "now" || state === "failed"
        const Name = isCurrent ? Body1Strong : Body1

        return (
          <li key={step} aria-current={isCurrent ? "step" : undefined} className={classes.step}>
            <StepIcon state={state} />
            <span className={classes.words}>
              <Name className={mergeClasses(state === "waiting" && classes.quiet)}>
                {NAMES[step][state === "done" ? "done" : "todo"]}
              </Name>
              {detail && <Caption1 className={classes.quiet}>{detail}</Caption1>}
            </span>
          </li>
        )
      })}
    </ol>
  )
}

function StepIcon({ state }: { state: StepState }) {
  switch (state) {
    case "done":
      return <StatusIcon status="passed" aria-label="Done" />
    case "failed":
      return <StatusIcon status="failed" aria-label="Failed" />
    case "now":
      return <Spinner size="tiny" aria-label="In progress" />
    case "waiting":
      return <Circle20Regular color={tokens.colorNeutralStroke1} />
  }
}
