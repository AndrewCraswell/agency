import { mkdir, writeFile } from "node:fs/promises"
import path from "node:path"
import { cancel, confirm, intro, isCancel, log, outro, select } from "@clack/prompts"
import type { ImageComparison, RunRecord, StoryResult } from "../contracts/runRecord.ts"
import { readBlob } from "../engine/blobs.ts"
import { checkBranch, findPreviousComparison, saveDecisions } from "../engine/decisions.ts"
import { describeEnvironmentChange } from "../engine/environmentChange.ts"
import { needsReview, summarizeRun, type ReviewPart } from "../engine/gate.ts"
import { plural } from "../plural.ts"
import { loadConfig, type ResolvedConfig } from "./config.ts"
import { loadLatestRun } from "./decide.ts"
import { openExternally } from "./openExternally.ts"
import { describeComparison, describeViolation, storyLabel } from "./output.ts"
import { readGitDetails } from "./processes.ts"

type Answer = "accepted" | "rejected" | "open" | "skip" | "stop"

/** Steps through the latest run's results, saving each decision as it is made. Returns the exit code. */
export async function review(): Promise<number> {
  if (!process.stdin.isTTY || !process.stdout.isTTY) {
    throw new Error("Review needs an interactive terminal. Use `refracto accept` or `refracto reject` instead.")
  }

  const config = await loadConfig(process.cwd())
  let run = await loadLatestRun(config)
  const steps = listSteps(run)
  const matching = steps.filter(
    ({ result, part }) => part === "image" && findPreviousComparison(result)?.status === "same"
  )
  const individual = steps.filter((step) => !matching.includes(step))
  const readCheckout = () => readGitDetails(process.cwd())

  if (steps.length > 0) {
    checkBranch(run, await readCheckout())
  }

  intro(steps.length === 0 ? "Nothing to review" : `${plural(steps.length, "decision")} to make`)
  const environmentChange = describeEnvironmentChange(run)

  if (environmentChange && steps.length > 0) {
    log.info(environmentChange)
  }

  for (const [index, step] of individual.entries()) {
    const answer = await askAbout(config, run, step, `${index + 1} of ${individual.length}`)

    if (answer === "stop") {
      cancel("Stopped. The decisions you made are saved.")

      return 1
    }

    if (answer !== "skip") {
      const decision = { key: step.result.key, part: step.part, decision: answer }
      run = await saveDecisions(config.records, run, [decision], await readCheckout())
    }
  }

  if (matching.length > 0) {
    const accepted = await confirm({
      message: `Accept the ${plural(matching.length, "story", "stories")} that ${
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
  outro(passed ? "Every result is accepted." : "Some results are still rejected, failed, or waiting for review.")

  return passed ? 0 : 1
}

interface ReviewStep {
  result: StoryResult
  part: ReviewPart
}

/** Lists what is left to decide. After a browser upgrade, the stories that changed most come first. */
function listSteps(run: RunRecord): ReviewStep[] {
  const results = run.results.some((result) => findPreviousComparison(result))
    ? run.results.toSorted((a, b) => differentShare(b) - differentShare(a))
    : run.results

  return results.flatMap((result) =>
    (["image", "violations"] as const)
      .filter((part) => needsReview(result, part) && result.decisions[part] === null)
      .map((part) => ({ result, part }))
  )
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

async function askAbout(
  config: ResolvedConfig,
  run: RunRecord,
  { result, part }: ReviewStep,
  position: string
): Promise<Exclude<Answer, "open">> {
  const images = part === "image" ? await exportImages(config, run, result) : []
  log.step(`${position}: ${storyLabel(result)}`)
  log.message([...describeStep(result, part), ...images.map((file) => path.relative(process.cwd(), file))].join("\n"))

  while (true) {
    const answer = await select<Answer>({
      showInstructions: false,
      message: part === "image" ? "Accept this image?" : "Accept these violations?",
      options: [
        { value: "accepted", label: "Accept" },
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

    if (answer !== "open") {
      return answer
    }

    for (const file of images) {
      openExternally(file, () => log.warn(`No image viewer opened. The file is ${file}.`))
    }
  }
}

function describeStep(result: StoryResult, part: ReviewPart): string[] {
  const { outcome } = result

  if (outcome.status === "removed") {
    return ["This story is no longer in the Storybook. Accept to delete its baseline."]
  }

  if (outcome.status !== "captured") {
    return []
  }

  if (part === "violations") {
    return outcome.accessibility.status === "checked"
      ? outcome.accessibility.violations.filter(({ isNew }) => isNew).map(describeViolation)
      : []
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
  const directory = path.join(".refracto", "runs", run.id, "images", result.storyId, result.mode)
  await mkdir(directory, { recursive: true })

  const files = await Promise.all(
    hashes.map(async ([name, hash]) => {
      const bytes = hash ? await readBlob(config.blobs, hash) : null

      if (!bytes) {
        return null
      }

      const file = path.resolve(directory, `${name}.png`)
      await writeFile(file, bytes)

      return file
    })
  )

  return files.filter((file) => file !== null)
}
