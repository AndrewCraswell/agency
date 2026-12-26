import type { CaptureEnvironment } from "../contracts/baselines.ts"
import type { FarmSession } from "../contracts/captureFarm.ts"
import type { CaptureModes } from "../contracts/captureMode.ts"
import type { StoryIdentity, StoryResult } from "../contracts/runRecord.ts"
import type { CaptureCrew } from "./captureCrew.ts"
import { planCaptures } from "./capturePlan.ts"
import { readVersion } from "./captureSettings.ts"
import { prepareStabilizers, type PreparedStabilizers } from "./pageStabilizers.ts"
import type { RunOptions } from "./run.ts"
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
  trace: StoryTrace
  requestedFiles: readonly string[]
  times: MachineTimes
}

/** When a machine did what, in milliseconds since 1970. They show what a run waited for. */
export interface MachineTimes {
  machine: string
  started: number
  gotProgram: number
  openedBrowser: number
  gotStorybook: number
  startedStory: number
  finishedStory: number
  /** How much its processors have worked so far, in milliseconds. */
  processor: number
}

/** Captures on the machines of a farm. They run `captureStories` with the same code as this machine would. */
export async function openFarmCrew(
  farm: FarmSession,
  options: Pick<RunOptions, "accessibility" | "buildDir" | "modes" | "projectDir" | "stabilizers" | "timeoutMs">
): Promise<CaptureCrew> {
  const { accessibility, buildDir, modes, projectDir, timeoutMs } = options
  const stabilizers = prepareStabilizers(options.stabilizers)

  async function prepare() {
    const [files, axeVersion, stories] = await Promise.all([
      packStorybook(buildDir, projectDir),
      readVersion("axe-core"),
      readStories(buildDir)
    ])

    const calm = planCaptures(stories, modes).filter(({ hasTest }) => !hasTest)

    const settings: MachineSettings = {
      modes,
      stabilizers,
      timeoutMs,
      axeVersion: accessibility ? axeVersion : null,
      examples: calm.filter((_story, index) => index % Math.ceil(calm.length / EXAMPLES) === 0)
    }

    await farm.prepare({ files, settings: JSON.stringify(settings) })
  }

  // The machines can unpack the Storybook while this one still finds out what to compare with.
  const [description] = await Promise.all([farm.waitForMachine(), prepare()])
  const { environment, rendererId, workers }: MachineDescription = JSON.parse(description)

  return {
    environment,
    rendererId,
    countWorkers: (stories) => Math.min(farm.machines * workers, stories),
    async capture(stories, onResult) {
      const results: StoryResult[] = []
      const traces = new Map<string, StoryTrace>()
      const requestedFiles = new Set<string>()

      // Tests take longest. A story that starts last and takes long would hold up the whole run.
      const answers = farm.share(
        stories
          .toSorted((a, b) => Number(b.identity.hasTest) - Number(a.identity.hasTest))
          .map((story) => JSON.stringify(story))
      )

      for await (const text of answers) {
        const answer: MachineAnswer = JSON.parse(text)
        results.push(answer.result)
        traces.set(answer.result.key, answer.trace)
        answer.requestedFiles.forEach((file) => requestedFiles.add(file))
        onResult?.(answer.result)
      }

      return { results, traces, requestedFiles }
    },
    close: () => farm.close()
  }
}
