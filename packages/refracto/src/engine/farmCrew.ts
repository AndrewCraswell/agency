import type { CaptureEnvironment } from "../contracts/baselines.ts"
import type { FarmSession, FarmTask } from "../contracts/captureFarm.ts"
import type { CaptureModes } from "../contracts/captureMode.ts"
import type { StoryIdentity, StoryResult } from "../contracts/runRecord.ts"
import type { CaptureCrew } from "./captureCrew.ts"
import { planCaptures } from "./capturePlan.ts"
import { readVersion } from "./captureSettings.ts"
import type { PlannedStory } from "./captureStories.ts"
import { createFileNames, type FileReference } from "./fileNames.ts"
import { prepareStabilizers, type PreparedStabilizers } from "./pageStabilizers.ts"
import type { RunOptions } from "./run.ts"
import type { StepTimes } from "./stepTimes.ts"
import { hasNoLook } from "./storyBaseline.ts"
import { readStories } from "./storybookBuild.ts"
import { packStorybook } from "./storybookPackage.ts"
import type { StoryTrace } from "./storyTrace.ts"

/** Enough for each page of a machine to take a few. */
const EXAMPLES = 32

/** What a machine of a farm says about itself once its browser runs. */
export interface MachineDescription {
  environment: CaptureEnvironment
  rendererId: string
  /** How many stories it captures at once. */
  workers: number
}

/** What a machine of a farm needs to know about the run. */
export interface MachineSettings {
  modes: CaptureModes
  stabilizers: PreparedStabilizers
  timeoutMs: number
  /** The version of axe, or null when accessibility checks are off for the whole run. */
  axeVersion: string | null
  /** Stories from everywhere in the Storybook. Machines of the next run can warm up with them. Tests could take long. */
  examples: readonly StoryIdentity[]
}

/** What a machine of a farm answers for one story. */
export interface MachineAnswer {
  result: StoryResult
  trace: Omit<StoryTrace, "files"> & { files: readonly FileReference[] }
  requestedFiles: readonly FileReference[]
  times: MachineTimes
  stepTimes: StepTimes
}

/** When a machine did what, in milliseconds since 1970. They show what a run waited for. */
export interface MachineTimes {
  machine: string
  started: number
  gotProgram: number
  openedBrowser: number
  /** When its pages were warm. 0 when it had no time for that. */
  warmedUp: number
  /** How busy its usual pages kept its processors, from 0 to 1. Null when it had no time to find out. */
  load: number | null
  /** How many pages it captures with. */
  pages: number
  /** How long the farm took to answer this machine the last time. */
  roundTripMs: number
  gotStorybook: number
  startedStory: number
  finishedStory: number
  /** How much its processors have worked so far, in milliseconds. */
  processor: number
}

export type FarmCrewOptions = Pick<
  RunOptions,
  "accessibility" | "buildDir" | "modes" | "projectDir" | "stabilizers" | "timeoutMs"
> & {
  /** Says what the farm has now. Work that keeps this program busy can wait for that. */
  onSent?(this: void, what: SentToFarm): void
}

/** What a farm gets, in this order: the Storybook, and then the stories to capture. */
export type SentToFarm = "storybook" | "stories"

/** Captures on the machines of a farm. They run `captureStories` with the same code as this machine would. */
export async function openFarmCrew(farm: FarmSession, options: FarmCrewOptions): Promise<CaptureCrew> {
  const { accessibility, buildDir, modes, onSent, projectDir, timeoutMs } = options
  const stabilizers = prepareStabilizers(options.stabilizers)
  const began = Date.now()

  async function prepare() {
    const [storybook, axeVersion, stories] = await Promise.all([
      packStorybook(buildDir, projectDir),
      readVersion("axe-core"),
      readStories(buildDir)
    ])

    const captures = planCaptures(stories, modes)
    const calm = captures.filter(({ hasTest }) => !hasTest)

    const settings: MachineSettings = {
      modes,
      stabilizers,
      timeoutMs,
      axeVersion: accessibility ? axeVersion : null,
      examples: takeEvenly(calm.length > 0 ? calm : captures, EXAMPLES)
    }

    await farm.prepare({
      files: storybook.bytes,
      later: storybook.later,
      settings: JSON.stringify(settings),
      spentMs: Date.now() - began
    })
    onSent?.("storybook")

    return createFileNames(storybook.siteFiles)
  }

  // The machines can unpack the Storybook while this one still finds out what to compare with.
  const [description, fileNames] = await Promise.all([farm.waitForMachine(), prepare()])
  const { environment, rendererId, workers }: MachineDescription = JSON.parse(description)

  return {
    environment,
    rendererId,
    countWorkers: (stories) => Math.min(farm.machines * workers, stories),
    async capture(stories, { onResult, rest }) {
      const results: StoryResult[] = []
      const traces = new Map<string, StoryTrace>()
      const requestedFiles = new Set<string>()
      const answers = await farm.share(createTasks(stories), rest && rest.then(createTasks))

      onSent?.("stories")

      for await (const text of answers) {
        const answer: MachineAnswer = JSON.parse(text)
        results.push(answer.result)
        traces.set(answer.result.key, { ...answer.trace, files: fileNames.restore(answer.trace.files) })
        fileNames.restore(answer.requestedFiles).forEach((file) => requestedFiles.add(file))
        onResult?.(answer.result)
      }

      return { results, traces, requestedFiles }
    },
    close: () => farm.close()
  }
}

function createTasks(stories: readonly PlannedStory[]): FarmTask[] {
  return (
    stories
      // Tests take longest. A story that starts last and takes long would hold up the whole run.
      .toSorted((a, b) => Number(b.identity.hasTest) - Number(a.identity.hasTest))
      .map((story) => ({
        name: story.identity.key,
        text: JSON.stringify(story),
        ...(story.known && hasNoLook(story.known) && { isNew: true })
      }))
  )
}

/** Returns at most `count` of the items, from everywhere in the list. */
function takeEvenly<Item>(items: readonly Item[], count: number): Item[] {
  const step = Math.ceil(items.length / count)

  return items.filter((_item, index) => index % step === 0)
}
