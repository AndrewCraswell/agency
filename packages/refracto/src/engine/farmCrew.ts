import type { CaptureEnvironment } from "../contracts/baselines.ts"
import type { FarmSession, FarmTask } from "../contracts/captureFarm.ts"
import type { CaptureModes } from "../contracts/captureMode.ts"
import type { StoryIdentity, StoryResult } from "../contracts/runRecord.ts"
import type { CaptureCrew } from "./captureCrew.ts"
import type { CaptureOptions } from "./captureCrew.ts"
import { readVersion } from "./captureSettings.ts"
import { createFileNames, type FileReference } from "./fileNames.ts"
import { prepareStabilizers, type PreparedStabilizers } from "./pageStabilizers.ts"
import type { RunOptions } from "./run.ts"
import type { StepTimes } from "./stepTimes.ts"
import { hasNoLook } from "./storyBaseline.ts"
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
  captures: readonly StoryIdentity[]
  /** Says what the farm has now. Work that keeps this program busy can wait for that. */
  onSent?(this: void, what: SentToFarm): void
}

/** What a farm gets, in this order: the Storybook, and then the stories to capture. */
export type SentToFarm = "storybook" | "stories"

/** Captures on the machines of a farm. They run `captureStories` with the same code as this machine would. */
export async function openFarmCrew(open: () => Promise<FarmSession>, options: FarmCrewOptions): Promise<CaptureCrew> {
  const { accessibility, buildDir, modes, onSent, projectDir, timeoutMs } = options
  const stabilizers = prepareStabilizers(options.stabilizers)
  const began = Date.now()

  const [storybook, axeVersion] = await Promise.all([packStorybook(buildDir, projectDir), readVersion("axe-core")])

  const { captures } = options
  const calm = captures.filter(({ hasTest }) => !hasTest)

  const settings: MachineSettings = {
    modes,
    stabilizers,
    timeoutMs,
    axeVersion: accessibility ? axeVersion : null,
    examples: takeEvenly(calm.length > 0 ? calm : captures, EXAMPLES)
  }

  const farm = await open()

  try {
    const [description] = await Promise.all([
      farm.waitForMachine(),
      farm
        .prepare({
          files: storybook.bytes,
          later: storybook.later,
          settings: JSON.stringify(settings),
          spentMs: Date.now() - began
        })
        .then(() => onSent?.("storybook"))
    ])

    const { environment, rendererId, workers }: MachineDescription = JSON.parse(description)
    const fileNames = createFileNames(storybook.siteFiles)

    return {
      environment,
      rendererId,
      countWorkers: (stories) => Math.min(farm.machines * workers, stories),
      async capture(stories, { onResult, rest, traces, findBaseline }) {
        const requestedFiles = new Set<string>()

        const answers = await farm.share(
          createTasks(stories, findBaseline),
          rest && rest.then((more) => createTasks(more, findBaseline))
        )

        onSent?.("stories")

        for await (const text of answers) {
          const answer: MachineAnswer = JSON.parse(text)
          traces.set(answer.result.key, { ...answer.trace, files: fileNames.restore(answer.trace.files) })
          fileNames.restore(answer.requestedFiles).forEach((file) => requestedFiles.add(file))
          onResult(answer.result)
        }

        return { requestedFiles }
      },
      close: () => farm.close()
    }
  } catch (error) {
    await farm.close().catch(() => undefined)
    throw error
  }
}

/** Send long tests first. Resolve each baseline only when the farm is ready for that task. */
function* createTasks(
  stories: readonly StoryIdentity[],
  findBaseline: CaptureOptions["findBaseline"]
): Generator<FarmTask> {
  for (const hasTest of [true, false]) {
    for (const identity of stories) {
      if (identity.hasTest === hasTest) {
        const known = findBaseline(identity.key)
        yield {
          name: identity.key,
          text: JSON.stringify({ identity, known }),
          ...(hasNoLook(known) && { isNew: true })
        }
      }
    }
  }
}

/** Returns at most `count` of the items, from everywhere in the list. */
function takeEvenly<Item>(items: readonly Item[], count: number): Item[] {
  const step = Math.ceil(items.length / count)

  return items.filter((_item, index) => index % step === 0)
}
