import path from "node:path"
import { CommandError } from "@better-apps/refracto/commandError"
import type { RunRecord } from "@better-apps/refracto/contracts/runRecord"
import type { SlicedRun } from "@better-apps/refracto/contracts/slicedRun"
import { checkBranch, saveDecisions, type ReviewDecision } from "@better-apps/refracto/engine/decisions"
import { readGitDetails } from "@better-apps/refracto/project/processes"
import { IGNORE_REASONS } from "@better-apps/refracto/review/ignoreReasons"
import { headOf } from "@better-apps/refracto/slicedRun"
import { ignoreNewIssues, rejectNewIssues } from "./issues.ts"
import { openFile } from "./openExternally.ts"
import { openLatestRun, loadProjectConfig, type ResolvedConfig } from "./openProject.ts"
import { findTextStream, print } from "./output.ts"
import { reviewQueue, reviewStanding, type ReviewStep, type ReviewQueue } from "./reviewQueue.ts"
import { layOutReview, type IssueScroll, type ReviewView, type StepDecision } from "./screens/drawReview.ts"
import { drawReviewEnd, type ReviewEndView } from "./screens/drawReviewEnd.ts"
import { openKeyboard, type Keyboard } from "./terminal/keyboard.ts"
import { openScreen } from "./terminal/openScreen.ts"
import { readSize, readTerminal } from "./terminal/readTerminal.ts"
import { viewStep } from "./viewReviewStep.ts"
import { describeOrigin, firstLine } from "./viewRun.ts"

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
  const slices = await openLatestRun(config)
  const run = headOf(slices)
  const queue = await reviewQueue(slices)
  const terminal = await readTerminal(findTextStream())

  if (queue.steps.length > 0) {
    checkBranch(run, await readGitDetails(process.cwd()))
  }

  const { choices, saved } = queue.steps.length
    ? await askAboutSteps(config, run, queue, terminal)
    : { choices: [], saved: null }

  const standing = saved ? await reviewStanding(saved) : { isDone: queue.passed, left: queue.steps.length }
  print(drawReviewEnd(viewEnd(run, queue.steps, choices, standing), { ...terminal, ...readSize(findTextStream()) }))

  return standing.isDone ? 0 : 1
}

type Choices = readonly (Choice | null)[]

/** What someone wants to do next. A choice also goes on. */
type Answer = { type: "back" | "next" | "stop" } | { type: "choice"; choice: Choice }

/** Shows one step after the other, until someone stops or the last one is done. */
async function askAboutSteps(
  config: ResolvedConfig,
  run: RunRecord,
  { steps, read }: ReviewQueue,
  terminal: Awaited<ReturnType<typeof readTerminal>>
): Promise<{ saved: SlicedRun | null; choices: Choices }> {
  const output = findTextStream()
  const keyboard = openKeyboard(process.stdin)

  const screen = openScreen(
    { write: (text) => output.write(text) },
    { hasKittyPictures: terminal.pictures === "kitty" }
  )

  const show = async (position: number) => {
    const { step, results } = await read(steps[position]!)

    return { step, shown: await viewStep({ ...run, results }, step, config.blobs) }
  }

  const views = new Map<number, ReturnType<typeof show>>()
  let saved: SlicedRun | null = null
  const choices: (Choice | null)[] = steps.map(() => null)
  const decisions: (StepDecision | null)[] = steps.map(() => null)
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
    const loading = views.get(index) ?? show(index)
    views.set(index, loading)

    return loading
  }

  output.on("resize", redraw)

  try {
    for (let position = 0; position < steps.length;) {
      for (const index of views.keys()) {
        if (Math.abs(position - index) > 1) {
          views.delete(index)
        }
      }

      const { step, shown } = await load(position)

      view = {
        title: describeOrigin(run, new Date()).title,
        position,
        decisions,
        step: shown,
        showsDifference: false,
        firstLine: 0,
        problem: null,
        offer: "keys",
        reasons: IGNORE_REASONS
      }
      redraw()
      keyboard.startOver()

      // Reading the next pictures already makes them appear at once. If that fails, the next step says why.
      if (position + 1 < steps.length) {
        void load(position + 1).catch(() => undefined)
      }

      const answer = await askAboutStep(view, display, keyboard)

      if (answer.type === "stop") {
        break
      }

      if (answer.type === "choice") {
        saved = await saveDecisions(
          config.records,
          run,
          toDecisions(step, answer.choice),
          await readGitDetails(process.cwd())
        )

        choices[position] = answer.choice
        decisions[position] = answer.choice.decision
      }

      position = answer.type === "back" ? Math.max(0, position - 1) : position + 1
    }
  } finally {
    output.off("resize", redraw)
    screen.close()
    keyboard.close()
  }

  return { saved, choices }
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

  const keys = step.part === "image" ? [step.result.key] : step.keys

  return keys.map((key) => ({
    key,
    part: "image",
    decision: decision === "approved" ? "accepted" : "rejected"
  }))
}

function viewEnd(
  run: RunRecord,
  steps: ReviewQueue["steps"],
  choices: Choices,
  { isDone, left }: Awaited<ReturnType<typeof reviewStanding>>
): ReviewEndView {
  const decided = steps.flatMap((step, index) => {
    const choice = choices[index]

    return choice ? [{ ...choice, step }] : []
  })

  const countPictures = (decision: StepDecision) =>
    decided
      .filter((choice) => choice.decision === decision && choice.step.part !== "violations")
      .reduce((sum, { step }) => sum + (step.part === "matching" ? step.keys.length : 1), 0)

  return {
    title: describeOrigin(run, new Date()).title,
    isDone,
    approved: countPictures("approved"),
    rejected: countPictures("rejected"),
    ignored: decided.flatMap(({ reason, step }) =>
      reason !== undefined && step.part === "violations" ? [{ id: firstLine(step.storyId), reason }] : []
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
