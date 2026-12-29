import { CommandError } from "@better-apps/refracto/commandError"
import type { RunRecord, StoryResult } from "@better-apps/refracto/contracts/runRecord"
import type { TestFailure, TestStep } from "@better-apps/refracto/contracts/testRecord"
import { passes } from "@better-apps/refracto/engine/gate"
import { plural } from "@better-apps/refracto/plural"
import { findByName, loadLatestRun } from "./decide.ts"
import { pictureFolder, type PicturePlaces } from "./exportPicture.ts"
import { loadProjectConfig } from "./openProject.ts"
import { describeDashboardRun, isOtherRun, readOtherRun, type OtherRun, type OtherRunFlags } from "./otherRun.ts"
import { findTextStream, print, printJson } from "./output.ts"
import { drawStory } from "./screens/drawStory.ts"
import type { KeyStore } from "./signIn/keyStore.ts"
import { describeForScripts } from "./status.ts"
import { readTerminal } from "./terminal/readTerminal.ts"
import { viewStory } from "./viewStory.ts"

export interface ShowFlags extends OtherRunFlags {
  json?: boolean
  /** Which of the changed parts of the picture to show up close, counted from 1. */
  area?: number | undefined
}

/** The README explains every field. */
interface TestStatus {
  status: "failed" | "passed"
  steps: readonly TestStep[] | null
  failure: TestFailure | null
}

/** Shows everything about one story of a run, or about one of its modes. Returns the exit code. */
export async function show(name: string, flags: ShowFlags, keys?: KeyStore): Promise<number> {
  if (isOtherRun(flags)) {
    return readOtherRun(flags, (other) => showIn(other.run, name, { ...flags, places: other.places, other }), keys)
  }

  const { blobs, ...config } = await loadProjectConfig()
  const run = await loadLatestRun({ blobs, ...config })

  return showIn(run, name, { ...flags, places: { blobs, folder: pictureFolder(run.id) }, other: null })
}

async function showIn(
  run: RunRecord,
  name: string,
  { area, json = false, places, other }: ShowFlags & { places: PicturePlaces; other: OtherRun | null }
): Promise<number> {
  const options = other?.options ?? ""
  const results = findByName(run.results, [name], other ? { run: "This run", options } : undefined)
  const code = results.every(passes) ? 0 : 1

  if (json) {
    if (area !== undefined) {
      throw new CommandError("With --json, `areas` has every change, so leave --area out.", { code: "invalidOption" })
    }

    const { branch, commit, id, startedAt } = run
    const dashboard = other?.dashboard ?? null

    printJson({
      run: { id, branch, commit, startedAt, ...describeDashboardRun(run, dashboard) },
      story: results[0]!.storyId,
      passed: code === 0,
      pictures: await Promise.all(
        results.map(async (result) => ({
          ...(await describeForScripts(run, result, places, dashboard?.projectAddress)),
          test: describeTest(result)
        }))
      )
    })

    return code
  }

  const view = await viewStory(run, name, { places, now: new Date(), other })

  if (area !== undefined && area > view.areas.length) {
    throw new CommandError(
      view.areas.length === 0
        ? "Nothing changed in this picture, so leave --area out."
        : `The picture changed in only ${plural(view.areas.length, "area")}.`,
      { code: "invalidOption", next: `refracto show ${name}${options}` }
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

  if (!outcome.test) {
    return null
  }

  // The page can still fail after its test has passed.
  return { status: failure || outcome.test.isUnfinished ? "failed" : "passed", steps, failure }
}
