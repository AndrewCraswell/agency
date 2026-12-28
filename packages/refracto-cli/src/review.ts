import path from "node:path"
import { CommandError } from "@better-apps/refracto/commandError"
import type { ImageComparison, RunRecord, StoryResult } from "@better-apps/refracto/contracts/runRecord"
import {
  checkBranch,
  findPreviousComparison,
  saveDecisions,
  type ReviewDecision
} from "@better-apps/refracto/engine/decisions"
import { describeEnvironmentChange } from "@better-apps/refracto/engine/environmentChange"
import { needsReview, summarizeRun, type ReviewPart } from "@better-apps/refracto/engine/gate"
import { plural } from "@better-apps/refracto/plural"
import { readGitDetails } from "@better-apps/refracto/project/processes"
import { IGNORE_REASONS } from "@better-apps/refracto/review/ignoreReasons"
import { cancel, confirm, intro, isCancel, log, outro, select } from "@clack/prompts"
import { loadLatestRun } from "./decide.ts"
import { exportPicture, pictureFolder } from "./exportPicture.ts"
import { ignoreNewIssues, listNewIssues, rejectNewIssues } from "./issues.ts"
import { openExternally } from "./openExternally.ts"
import { loadProjectConfig, type ResolvedConfig } from "./openProject.ts"
import { describeComparison, describeNamedRun, describeViolation, storyLabel } from "./output.ts"

/** The decisions to save, or what to do without any. */
type Answer = readonly ReviewDecision[] | "skip" | "stop"

interface ImageStep {
  part: "image"
  result: StoryResult
}

/** Ignoring an issue is about the whole story, so one question covers every mode that has new ones. */
interface IssuesStep {
  part: "violations"
  results: readonly StoryResult[]
}

type ReviewStep = ImageStep | IssuesStep

/** Steps through the latest run's results, saving each decision as it is made. Returns the exit code. */
export async function review({ json = false }: { json?: boolean }): Promise<number> {
  if (json || !process.stdin.isTTY || !process.stdout.isTTY) {
    throw new CommandError(
      "A review asks questions, so it needs an interactive terminal and has no JSON. Use `refracto approve`, `refracto ignore`, or `refracto reject` instead.",
      { code: "terminalNeeded", next: "refracto status --json" }
    )
  }

  const config = await loadProjectConfig()
  let run = await loadLatestRun(config)
  const steps = listSteps(run)

  const matching = steps.filter(
    (step): step is ImageStep => step.part === "image" && findPreviousComparison(step.result)?.status === "same"
  )

  const together = new Set<ReviewStep>(matching)
  const individual = steps.filter((step) => !together.has(step))
  const readCheckout = () => readGitDetails(process.cwd())

  if (steps.length > 0) {
    checkBranch(run, await readCheckout())
  }

  intro(steps.length === 0 ? "Nothing to review" : `${plural(steps.length, "decision")} to make`)
  const environmentChange = describeEnvironmentChange(run)

  if (environmentChange && steps.length > 0) {
    log.info(environmentChange)
  }

  const named = describeNamedRun(run)

  if (named) {
    log.info(named)
  }

  for (const [index, step] of individual.entries()) {
    const position = `${index + 1} of ${individual.length}`

    const answer =
      step.part === "image"
        ? await askAboutImage(config, run, step.result, position)
        : await askAboutIssues(step.results, position)

    if (answer === "stop") {
      cancel("Stopped. The decisions you made are saved.")

      return 1
    }

    if (answer !== "skip") {
      run = await saveDecisions(config.records, run, answer, await readCheckout())
    }
  }

  if (matching.length > 0) {
    const accepted = await confirm({
      message: `Approve the ${plural(matching.length, "story", "stories")} that ${
        matching.length === 1 ? "looks" : "look"
      } the same as before?`
    })

    if (accepted === true) {
      run = await saveDecisions(
        config.records,
        run,
        matching.map(({ result }) => ({ key: result.key, part: "image", decision: "accepted" })),
        await readCheckout()
      )
    }
  }

  const { passed } = summarizeRun(run)
  outro(passed ? "Nothing left to review." : "Some results are still rejected, failed, or waiting for review.")

  return passed ? 0 : 1
}

/**
 * Lists what is left to decide. After a browser upgrade, the stories that changed most come first. The issues of a story
 * come after the images of the modes that have them.
 */
export function listSteps(run: RunRecord): ReviewStep[] {
  const results = run.results.some((result) => findPreviousComparison(result))
    ? run.results.toSorted((a, b) => differentShare(b) - differentShare(a))
    : run.results

  const isOpen = (result: StoryResult, part: ReviewPart) => needsReview(result, part) && result.decisions[part] === null

  const withIssues = Map.groupBy(
    results.filter((result) => isOpen(result, "violations")),
    ({ storyId }) => storyId
  )

  return results.flatMap((result): ReviewStep[] => {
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

async function askAboutImage(
  config: ResolvedConfig,
  run: RunRecord,
  result: StoryResult,
  position: string
): Promise<Answer> {
  const images = await exportImages(config, run, result)
  log.step(`${position}: ${storyLabel(result)}`)
  log.message([...describeImage(result), ...images.map((file) => path.relative(process.cwd(), file))].join("\n"))

  while (true) {
    const answer = await select<"accepted" | "rejected" | "open" | "skip" | "stop">({
      showInstructions: false,
      message: "Approve this image?",
      options: [
        { value: "accepted", label: "Approve" },
        { value: "rejected", label: "Reject" },
        ...(images.length > 0
          ? [{ value: "open" as const, label: images.length === 1 ? "Open image" : "Open images" }]
          : []),
        { value: "skip", label: "Decide later" },
        { value: "stop", label: "Stop reviewing" }
      ]
    })

    if (isCancel(answer)) {
      return "stop"
    }

    if (answer === "accepted" || answer === "rejected") {
      return [{ key: result.key, part: "image", decision: answer }]
    }

    if (answer !== "open") {
      return answer
    }

    for (const file of images) {
      openExternally(file, () => log.warn(`No image viewer opened. The file is ${file}.`))
    }
  }
}

/** Asks about the new issues of a story, and why to ignore them. Choosing from a list always gives a reason. */
async function askAboutIssues(results: readonly StoryResult[], position: string): Promise<Answer> {
  const issues = listNewIssues(results)
  const modes = results.map(({ mode }) => mode).join(", ")
  log.step(`${position}: ${storyLabel({ ...results[0]!, mode: modes })}`)
  log.message(issues.map(describeViolation).join("\n"))

  const answer = await select<"ignore" | "reject" | "skip" | "stop">({
    showInstructions: false,
    message: issues.length === 1 ? "Ignore this issue?" : `Ignore these ${issues.length} issues?`,
    options: [
      { value: "ignore", label: "Ignore" },
      { value: "reject", label: "Reject" },
      { value: "skip", label: "Decide later" },
      { value: "stop", label: "Stop reviewing" }
    ]
  })

  if (isCancel(answer)) {
    return "stop"
  }

  if (answer === "reject") {
    return rejectNewIssues(results)
  }

  if (answer !== "ignore") {
    return answer
  }

  const reason = await select({
    showInstructions: false,
    message: "Choose a reason",
    options: IGNORE_REASONS.map((value) => ({ value, label: value }))
  })

  return isCancel(reason) ? "stop" : ignoreNewIssues(results, reason)
}

function describeImage({ outcome }: StoryResult): string[] {
  if (outcome.status === "removed") {
    return ["This story is no longer in the Storybook. Approve to delete its baseline."]
  }

  if (outcome.status !== "captured") {
    return []
  }

  const { visual } = outcome

  if (visual.status === "changed") {
    const note = visual.unstable ? ["Two captures of this story disagreed, so the difference may not be yours."] : []

    return [`${describeComparison(visual.comparison)}.`, ...note]
  }

  const note = visual.unstable ? ["Two captures of this story disagreed, so this image may be the wrong one."] : []

  return visual.status === "new" && visual.previous
    ? [`Compared with the previous environment: ${describeComparison(visual.previous.comparison)}.`, ...note]
    : ["This story is new.", ...note]
}

/** Copies a story's images into the run folder under readable names. */
async function exportImages(config: ResolvedConfig, run: RunRecord, result: StoryResult): Promise<string[]> {
  const { outcome } = result

  if (outcome.status !== "captured" || outcome.visual.status === "unchanged") {
    return []
  }

  const { visual } = outcome
  const comparison = findComparison(result)

  const hashes = [
    ["before", visual.status === "changed" ? visual.baseline : visual.previous?.image],
    ["after", visual.image],
    ["difference", comparison?.status === "different" ? comparison.diffImage : undefined]
  ] as const

  const places = { blobs: config.blobs, folder: pictureFolder(run.id) }

  const files = await Promise.all(
    hashes.flatMap(([name, hash]) => (hash ? [exportPicture(places, result, name, hash)] : []))
  )

  return files.filter((file) => file !== null).map((file) => path.resolve(file))
}
