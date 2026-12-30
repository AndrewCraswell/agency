import path from "node:path"
import { CommandError } from "@better-apps/refracto/commandError"
import type { ImageComparison, RunRecord, StoryResult } from "@better-apps/refracto/contracts/runRecord"
import {
  checkBranch,
  findPreviousComparison,
  saveDecisions,
  type ReviewDecision
} from "@better-apps/refracto/engine/decisions"
import { needsReview, summarizeRun, type ReviewPart } from "@better-apps/refracto/engine/gate"
import { readGitDetails } from "@better-apps/refracto/project/processes"
import { IGNORE_REASONS } from "@better-apps/refracto/review/ignoreReasons"
import { joinRun } from "@better-apps/refracto/slicedRun"
import { loadLatestRun } from "./decide.ts"
import { ignoreNewIssues, rejectNewIssues } from "./issues.ts"
import { openFile } from "./openExternally.ts"
import { loadProjectConfig, type ResolvedConfig } from "./openProject.ts"
import { findTextStream, print } from "./output.ts"
import { layOutReview, type IssueScroll, type ReviewView, type StepDecision } from "./screens/drawReview.ts"
import { drawReviewEnd, type ReviewEndView } from "./screens/drawReviewEnd.ts"
import { openKeyboard, type Keyboard } from "./terminal/keyboard.ts"
import { openScreen } from "./terminal/openScreen.ts"
import { readSize, readTerminal } from "./terminal/readTerminal.ts"
import { viewStep } from "./viewReviewStep.ts"
import { describeOrigin, firstLine } from "./viewRun.ts"

interface ImageStep {
  part: "image"
  result: StoryResult
}

/** Ignoring an issue is about the whole story, so one question covers every mode that has new ones. */
interface IssuesStep {
  part: "violations"
  results: readonly StoryResult[]
}

/** After a browser upgrade, nobody has to look at the stories that look the same as before. */
interface MatchingStep {
  part: "matching"
  results: readonly StoryResult[]
}

export type ReviewStep = ImageStep | IssuesStep | MatchingStep

/** What someone decided about a step. */
interface Choice {
  decision: StepDecision
  /** Why the issues are ignored. */
  reason?: string
}

/** Goes through what is open in the latest run, and saves each decision as it is made. Returns the exit code. */
export async function review({ json = false }: { json?: boolean }): Promise<number> {
  if (json || !process.stdin.isTTY || !process.stdout.isTTY) {
    throw new CommandError(
      "A review asks questions, so it needs an interactive terminal and has no JSON. Use `refracto approve`, `refracto ignore`, or `refracto reject` instead.",
      { code: "terminalNeeded", next: "refracto status --json" }
    )
  }

  const config = await loadProjectConfig()
  const run = await loadLatestRun(config)
  const steps = groupMatching(listSteps(run))
  const terminal = await readTerminal(findTextStream())

  if (steps.length === 0) {
    print(drawReviewEnd(viewEnd(run, [], []), terminal))

    return summarizeRun(run).passed ? 0 : 1
  }

  checkBranch(run, await readGitDetails(process.cwd()))
  const { choices, run: reviewed } = await askAboutSteps(config, run, steps, terminal)
  print(drawReviewEnd(viewEnd(reviewed, steps, choices), { ...terminal, ...readSize(findTextStream()) }))

  return summarizeRun(reviewed).passed ? 0 : 1
}

type Choices = readonly (Choice | null)[]

/** What someone wants to do next. A choice also goes on. */
type Answer = { type: "back" | "next" | "stop" } | { type: "choice"; choice: Choice }

/** Shows one step after the other, until someone stops or the last one is done. */
async function askAboutSteps(
  config: ResolvedConfig,
  firstRun: RunRecord,
  steps: readonly ReviewStep[],
  terminal: Awaited<ReturnType<typeof readTerminal>>
): Promise<{ run: RunRecord; choices: Choices }> {
  const output = findTextStream()
  const keyboard = openKeyboard(process.stdin)

  const screen = openScreen(
    { write: (text) => output.write(text) },
    { hasKittyPictures: terminal.pictures === "kitty" }
  )

  const views = new Map<number, ReturnType<typeof viewStep>>()
  let run = firstRun
  let choices: Choices = steps.map(() => null)
  let view: ReviewView | null = null
  let places: IssueScroll = { up: null, down: null }

  const draw = (changes: Partial<ReviewView>) => {
    if (view) {
      view = { ...view, ...changes }
      // The window can have another size by now.
      const { text, scroll } = layOutReview(view, { ...terminal, ...readSize(output) })
      places = scroll
      screen.draw(text)
    }
  }

  const redraw = () => draw({})

  const display: Display = {
    // What an earlier key said makes room again.
    draw: (changes) => draw({ problem: null, ...changes }),
    scroll: (direction) => {
      const firstLine = places[direction]

      if (firstLine !== null) {
        draw({ problem: null, firstLine })
      }
    }
  }

  const load = (index: number) => {
    const step = steps[index]
    const loading = views.get(index) ?? (step ? viewStep(run, step, config.blobs) : null)

    if (loading) {
      views.set(index, loading)
    }

    return loading
  }

  output.on("resize", redraw)

  try {
    for (let position = 0; position < steps.length;) {
      const step = steps[position]!

      view = {
        title: describeOrigin(run, new Date()).title,
        position,
        decisions: choices.map((choice) => choice?.decision ?? null),
        step: (await load(position))!,
        showsDifference: false,
        firstLine: 0,
        problem: null,
        offer: "keys",
        reasons: IGNORE_REASONS
      }
      redraw()
      keyboard.startOver()
      // Reading the next pictures already makes them appear at once. If that fails, the next step says why.
      void Promise.allSettled([load(position + 1)])
      const answer = await askAboutStep(view, display, keyboard)

      if (answer.type === "stop") {
        break
      }

      if (answer.type === "choice") {
        const saved = await saveDecisions(
          config.records,
          run,
          toDecisions(step, answer.choice),
          await readGitDetails(process.cwd())
        )

        run = await joinRun(saved)
        choices = choices.with(position, answer.choice)
      }

      position = answer.type === "back" ? Math.max(0, position - 1) : position + 1
      views.delete(position - 2)
    }
  } finally {
    output.off("resize", redraw)
    screen.close()
    keyboard.close()
  }

  return { run, choices }
}

/** Changes what the screen shows of a step. */
interface Display {
  draw(this: void, changes: Partial<ReviewView>): void
  scroll(this: void, direction: "down" | "up"): void
}

/** Waits for a key that ends the step, and does what the others say. */
async function askAboutStep({ step }: ReviewView, display: Display, keyboard: Keyboard): Promise<Answer> {
  const { draw } = display
  let showsDifference = false
  let showsMore = false

  while (true) {
    switch (await keyboard.read()) {
      case "a":
        if (step.kind !== "issues") {
          return { type: "choice", choice: { decision: "approved" } }
        }

        break
      case "r":
        if (step.kind !== "matching") {
          return { type: "choice", choice: { decision: "rejected" } }
        }

        break
      case "i":
        if (step.kind === "issues") {
          const answer = await askForReason(display, keyboard)

          if (answer) {
            return answer
          }

          draw({ offer: "keys" })
        }

        break
      case "d":
        if (step.kind === "picture" && step.difference) {
          showsDifference = !showsDifference
          draw({ showsDifference })
        }

        break
      case "down":
      case "j":
        display.scroll("down")
        break
      case "up":
      case "k":
        display.scroll("up")
        break
      case "o":
        if (step.kind !== "matching") {
          openPictures(step.files, draw)
        }

        break
      case "?":
        showsMore = !showsMore
        draw({ offer: showsMore ? "more" : "keys" })
        break
      case "left":
      case "p":
        return { type: "back" }
      case "right":
      case "n":
        return { type: "next" }
      case "q":
        return { type: "stop" }
      default:
    }
  }
}

/** Opens the pictures in the program that this computer has for them. */
function openPictures(files: readonly string[], draw: Display["draw"]): void {
  for (const file of files) {
    openFile(path.resolve(file), () =>
      draw({ problem: `No image viewer opened. The pictures are in ${path.posix.dirname(file)}.` })
    )
  }
}

/** Asks why the issues can be ignored. Returns null when someone changes their mind. */
async function askForReason({ draw, scroll }: Display, { read, startOver }: Keyboard): Promise<Answer | null> {
  draw({ offer: "reasons" })
  startOver()

  while (true) {
    const key = await read()

    if (key === "q") {
      return { type: "stop" }
    }

    if (key === "escape") {
      return null
    }

    if (key === "down" || key === "up") {
      scroll(key)
    }

    const reason = IGNORE_REASONS[Number(key) - 1]

    if (reason) {
      return { type: "choice", choice: { decision: "ignored", reason } }
    }
  }
}

function toDecisions(step: ReviewStep, { decision, reason = "" }: Choice): ReviewDecision[] {
  if (step.part === "violations") {
    return decision === "ignored" ? ignoreNewIssues(step.results, reason) : rejectNewIssues(step.results)
  }

  const results = step.part === "image" ? [step.result] : step.results

  return results.map(({ key }) => ({
    key,
    part: "image",
    decision: decision === "approved" ? "accepted" : "rejected"
  }))
}

/** Puts the stories that look the same as before into one step, at the end. */
function groupMatching(steps: readonly ReviewStep[]): ReviewStep[] {
  const isMatching = (step: ReviewStep) =>
    step.part === "image" && findPreviousComparison(step.result)?.status === "same"

  const results = steps.flatMap((step) => (step.part === "image" && isMatching(step) ? [step.result] : []))

  return [
    ...steps.filter((step) => !isMatching(step)),
    ...(results.length > 0 ? [{ part: "matching" as const, results }] : [])
  ]
}

function viewEnd(run: RunRecord, steps: readonly ReviewStep[], choices: Choices): ReviewEndView {
  const isDone = summarizeRun(run).passed
  const left = listSteps(run).length

  const decided = steps.flatMap((step, index) => {
    const choice = choices[index]

    return choice ? [{ ...choice, step }] : []
  })

  const countPictures = (decision: StepDecision) =>
    decided
      .filter((choice) => choice.decision === decision && choice.step.part !== "violations")
      .reduce((sum, { step }) => sum + (step.part === "image" ? 1 : step.results.length), 0)

  return {
    title: describeOrigin(run, new Date()).title,
    isDone,
    approved: countPictures("approved"),
    rejected: countPictures("rejected"),
    ignored: decided.flatMap(({ reason, step }) =>
      reason !== undefined && step.part === "violations" ? [{ id: firstLine(step.results[0]!.storyId), reason }] : []
    ),
    rejectedIssues: decided.filter(({ decision, step }) => decision === "rejected" && step.part === "violations")
      .length,
    left,
    next: isDone
      ? []
      : [
          left > 0
            ? { command: "refracto review", reason: "Go on with the others" }
            : { command: "refracto run", reason: "Check again after a fix" }
        ]
  }
}

/**
 * Lists what is left to decide. After a browser upgrade, the stories that changed most come first. The issues of a story
 * come after the images of the modes that have them.
 */
export function listSteps(run: RunRecord): (ImageStep | IssuesStep)[] {
  const results = run.results.some((result) => findPreviousComparison(result))
    ? run.results.toSorted((a, b) => differentShare(b) - differentShare(a))
    : run.results

  const isOpen = (result: StoryResult, part: ReviewPart) => needsReview(result, part) && result.decisions[part] === null

  const withIssues = Map.groupBy(
    results.filter((result) => isOpen(result, "violations")),
    ({ storyId }) => storyId
  )

  return results.flatMap((result): (ImageStep | IssuesStep)[] => {
    const modes = withIssues.get(result.storyId) ?? []

    return [
      ...(isOpen(result, "image") ? [{ part: "image" as const, result }] : []),
      ...(modes.at(-1) === result ? [{ part: "violations" as const, results: modes }] : [])
    ]
  })
}

function differentShare(result: StoryResult): number {
  const comparison = findComparison(result)

  if (!comparison || comparison.status === "unavailable") {
    return 1
  }

  return comparison.status === "same" ? 0 : comparison.differentPixels / comparison.totalPixels
}

function findComparison(result: StoryResult): ImageComparison | null {
  const { outcome } = result

  if (outcome.status !== "captured") {
    return null
  }

  return outcome.visual.status === "changed" ? outcome.visual.comparison : findPreviousComparison(result)
}
