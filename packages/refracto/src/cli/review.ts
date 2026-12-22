import { spawn } from "node:child_process"
import { mkdir, writeFile } from "node:fs/promises"
import path from "node:path"
import { cancel, confirm, intro, isCancel, log, outro, select } from "@clack/prompts"
import type { ImageComparison, RunRecord, StoryResult } from "../contracts/runRecord.ts"
import { readBlob } from "../engine/blobs.ts"
import { findPreviousComparison } from "../engine/decisions.ts"
import { needsReview, summarizeRun, type ReviewPart } from "../engine/gate.ts"
import { loadConfig, type ResolvedConfig } from "./config.ts"
import { loadLatestRun, saveDecisions } from "./decide.ts"
import { describeComparison, describeEnvironmentChange, describeViolation, plural, storyLabel } from "./output.ts"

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
      run = await saveDecisions(config, run, [{ key: step.result.key, part: step.part, decision: answer }])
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
        config,
        run,
        matching.map(({ result }) => ({ key: result.key, part: "image", decision: "accepted" }))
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

    images.forEach(openFile)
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

  return visual.status === "new" && visual.previous
    ? [`Compared with the previous environment: ${describeComparison(visual.previous.comparison)}.`]
    : ["This story is new."]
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

function openFile(file: string): void {
  const openers: Partial<Record<NodeJS.Platform, string>> = { darwin: "open", win32: "explorer.exe" }
  const child = spawn(openers[process.platform] ?? "xdg-open", [file], { detached: true, stdio: "ignore" })
  child.once("error", () => log.warn(`No image viewer opened. The file is ${file}.`))
  child.unref()
}
