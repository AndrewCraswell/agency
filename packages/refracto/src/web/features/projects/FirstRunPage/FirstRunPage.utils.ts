import { plural } from "../../../../plural.ts"
import type { FirstRun, FirstRunProblem, FirstRunStep } from "../../../../review/model.ts"
import type { ProjectNeed } from "../../../../review/projects.ts"
import { formatRunTime } from "../../../shared/format.ts"

const STEPS: readonly FirstRunStep[] = ["pullRequest", "storybook", "stories", "pictures"]

/** These only take longer. Everything else needs someone. */
const PATIENCE: ReadonlySet<FirstRunProblem["kind"]> = new Set(["queued", "silent"])

/** The only problem that the steps show, next to the log. The others take the whole page. */
export type StepProblem = Extract<FirstRunProblem, { kind: "storybookFailed" }>

export type StepState = "done" | "failed" | "now" | "waiting"

export interface DescribedStep {
  step: FirstRunStep
  state: StepState
  detail: string | null
}

export function hasOwnPage(problem: FirstRunProblem | null): problem is Exclude<FirstRunProblem, StepProblem> {
  return problem !== null && problem.kind !== "storybookFailed"
}

export function needOf({ problem }: Pick<FirstRun, "problem">): ProjectNeed {
  return problem && !PATIENCE.has(problem.kind) ? "fix" : "setup"
}

export function describeSteps(run: FirstRun): DescribedStep[] {
  const current = findCurrent(run)

  return STEPS.map((step, index) => {
    if (index < current) {
      return { step, state: "done", detail: describeDone(step, run) }
    }

    if (index > current) {
      return { step, state: "waiting", detail: null }
    }

    return run.problem?.kind === "storybookFailed"
      ? { step, state: "failed", detail: `Stopped after ${describeSeconds(run.problem.afterSeconds)}` }
      : { step, state: run.problem ? "failed" : "now", detail: null }
  })
}

/** An open pull request is done, also before anything is known about its run. */
function findCurrent({ step, pullRequest }: FirstRun): number {
  if (step === null) {
    return STEPS.length
  }

  return step === "pullRequest" && pullRequest ? 1 : STEPS.indexOf(step)
}

function describeDone(step: FirstRunStep, { pullRequest, buildSeconds, componentCount }: FirstRun): string | null {
  switch (step) {
    case "pullRequest":
      return pullRequest && `${pullRequest.title} #${pullRequest.number}`
    case "storybook":
      return buildSeconds === null ? null : describeSeconds(buildSeconds)
    case "stories":
      return componentCount === null ? null : `In ${plural(componentCount, "component")}`
    case "pictures":
      return null
  }
}

function describeSeconds(seconds: number): string {
  return seconds < 60 ? plural(seconds, "second") : formatRunTime(seconds * 1000)
}
