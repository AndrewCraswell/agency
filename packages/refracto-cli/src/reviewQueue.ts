import assert from "node:assert/strict"
import type { ImageComparison, RunRecord, StoryResult } from "@better-apps/refracto/contracts/runRecord"
import type { SlicedRun } from "@better-apps/refracto/contracts/slicedRun"
import { findPreviousComparison } from "@better-apps/refracto/engine/decisions"
import { gatherEnvironmentChange } from "@better-apps/refracto/engine/environmentChange"
import { needsReview, allPass, type ReviewPart } from "@better-apps/refracto/engine/gate"
import { findStory } from "@better-apps/refracto/review/local/describeChanges"
import { headOf, readChanges } from "@better-apps/refracto/slicedRun"

type Question =
  | { part: "image"; storyId: string; key: string }
  | { part: "violations"; storyId: string }
  | { part: "matching"; keys: readonly string[]; note: string | null }

export type ReviewStep =
  | { part: "image"; result: StoryResult }
  | { part: "violations"; results: readonly StoryResult[] }
  | Extract<Question, { part: "matching" }>

const isOpen = (result: StoryResult, part: ReviewPart) => needsReview(result, part) && result.decisions[part] === null

export const hasQuestions = (run: RunRecord) =>
  run.results.some((result) => isOpen(result, "image") || isOpen(result, "violations"))

/** Keep the order of the questions fixed, even as decisions change what is open in the saved run. */
export async function reviewQueue(run: SlicedRun) {
  const modes: { storyId: string; key: string; image: boolean; issues: boolean; share: number }[] = []
  const matching: string[] = []
  const change = gatherEnvironmentChange(headOf(run))
  let upgraded = false
  let passed = true

  for await (const [slice] of readChanges(run)) {
    change.add(slice)
    passed &&= allPass(slice)

    for (const result of slice.results) {
      const previous = findPreviousComparison(result)
      upgraded ||= previous !== null
      const image = isOpen(result, "image")
      const issues = isOpen(result, "violations")
      const same = image && previous?.status === "same"

      if (same) {
        matching.push(result.key)
      }

      if ((image && !same) || issues) {
        modes.push({
          storyId: result.storyId,
          key: result.key,
          image: image && !same,
          issues,
          share: differentShare(result)
        })
      }
    }
  }

  if (upgraded) {
    modes.sort((a, b) => b.share - a.share)
  }

  // Ask about all the issues of a story after the last mode that has one.
  const last = new Map<string, string>()

  for (const { issues, storyId, key } of modes) {
    if (issues) {
      last.set(storyId, key)
    }
  }

  const steps: Question[] = []

  for (const { storyId, key, image } of modes) {
    if (image) {
      steps.push({ part: "image", storyId, key })
    }

    if (last.get(storyId) === key) {
      steps.push({ part: "violations", storyId })
    }
  }

  if (matching.length) {
    steps.push({ part: "matching", keys: matching, note: change.finish() })
  }

  /** Read just this story from the original snapshot. Going back can revisit an already decided question. */
  async function read(question: Question): Promise<{ step: ReviewStep; results: readonly StoryResult[] }> {
    if (question.part === "matching") {
      return { step: question, results: [] }
    }

    const results = await findStory(run, question.storyId)
    assert(results)

    if (question.part === "image") {
      const result = results.find((result) => result.key === question.key)
      assert(result)

      return { step: { part: "image", result }, results }
    }

    const issues = results.filter((result) => isOpen(result, "violations"))

    if (upgraded) {
      issues.sort((a, b) => differentShare(b) - differentShare(a))
    }

    return { step: { part: "violations", results: issues }, results }
  }

  return { steps, read, passed }
}

export type ReviewQueue = Awaited<ReturnType<typeof reviewQueue>>

/** The last save may include decisions made by someone else. Count what is actually left. */
export async function reviewStanding(run: SlicedRun) {
  let isDone = true
  let left = 0

  for await (const [slice] of readChanges(run)) {
    isDone &&= allPass(slice)
    const issues = new Set<string>()

    for (const result of slice.results) {
      if (isOpen(result, "image")) {
        left++
      }

      if (isOpen(result, "violations")) {
        issues.add(result.storyId)
      }
    }

    left += issues.size
  }

  return { isDone, left }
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
