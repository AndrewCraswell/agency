import { CommandError } from "@better-apps/refracto/commandError"
import type { StoryResult } from "@better-apps/refracto/contracts/runRecord"
import type { TestFailure, TestStep } from "@better-apps/refracto/contracts/testRecord"
import { passes } from "@better-apps/refracto/engine/gate"
import { plural } from "@better-apps/refracto/plural"
import { findByName, loadLatestRun } from "./decide.ts"
import { pictureFolder } from "./exportPicture.ts"
import { loadProjectConfig } from "./openProject.ts"
import { findTextStream, print, printJson } from "./output.ts"
import { drawStory } from "./screens/drawStory.ts"
import { describeForScripts } from "./status.ts"
import { readTerminal } from "./terminal/readTerminal.ts"
import { viewStory } from "./viewStory.ts"

export interface ShowFlags {
  json?: boolean
  /** Which of the changed parts of the picture to show up close, counted from 1. */
  area?: number
}

/** The README explains every field. */
interface TestStatus {
  status: "failed" | "passed"
  steps: readonly TestStep[] | null
  failure: TestFailure | null
}

/** Shows everything about one story of the newest run, or about one of its modes. Returns the exit code. */
export async function show(name: string, { area, json = false }: ShowFlags): Promise<number> {
  const config = await loadProjectConfig()
  const run = await loadLatestRun(config)
  const results = findByName(run.results, [name])
  const code = results.every(passes) ? 0 : 1

  if (json) {
    if (area !== undefined) {
      throw new CommandError("With --json, `areas` has every change, so leave --area out.", { code: "invalidOption" })
    }

    const { branch, commit, id, startedAt } = run
    const places = { blobs: config.blobs, folder: pictureFolder(id) }

    printJson({
      run: { id, branch, commit, startedAt },
      story: results[0]!.storyId,
      passed: code === 0,
      pictures: await Promise.all(
        results.map(async (result) => ({
          ...(await describeForScripts(run, result, places)),
          test: describeTest(result)
        }))
      )
    })

    return code
  }

  const view = await viewStory(run, name, { blobs: config.blobs, now: new Date() })

  if (area !== undefined && area > view.areas.length) {
    throw new CommandError(
      view.areas.length === 0
        ? "Nothing changed in this picture, so leave --area out."
        : `The picture changed in only ${plural(view.areas.length, "area")}.`,
      { code: "invalidOption", next: `refracto show ${name}` }
    )
  }

  print(drawStory({ ...view, area: area ?? null }, await readTerminal(findTextStream())))

  return code
}

/** What a test did, step by step. Null when the story has none, or when it never started. */
function describeTest({ hasTest, outcome }: StoryResult): TestStatus | null {
  if (!hasTest || outcome.status === "removed") {
    return null
  }

  const { failure = null, steps = null } = outcome.test ?? {}

  if (outcome.status === "captured") {
    return { status: "passed", steps, failure }
  }

  if (outcome.reason === "play") {
    return { status: "failed", steps, failure }
  }

  if (!steps) {
    return null
  }

  // The page can still fail after its test has passed. A test that ran out of time leaves a step that never passed.
  const hasPassed = failure === null && steps.every(({ status }) => status === "passed")

  return { status: hasPassed ? "passed" : "failed", steps, failure }
}
