import { randomUUID } from "node:crypto"
import { readFile } from "node:fs/promises"
import { availableParallelism, cpus } from "node:os"
import { sumBy } from "es-toolkit"
import { localRunner } from "../adapters/localRunner.ts"
import { imagesIn } from "../adapters/objectStorage.ts"
import { openSession } from "../engine/browserSession.ts"
import { captureStories, type PlannedStory } from "../engine/captureStories.ts"
import type { MachineAnswer, MachineDescription, MachineSettings } from "../engine/farmCrew.ts"
import { unpackStorybook } from "../engine/storybookPackage.ts"
import { fileKey } from "./farmAt.ts"
import { httpObjects } from "./httpObjects.ts"
import { connectToRun } from "./machineLink.ts"
import { objectCache } from "./objectCache.ts"

/*
 * What every machine of a farm runs. A run brings it along, so a farm never has to be updated for a change to Refracto. The
 * farm's image has the browser, the fonts, and Playwright.
 */

/** Only this machine can reach it. The farm passes it on to the run that the machine belongs to. */
const address = process.env.REFRACTO_FARM ?? "http://farm.refracto"
const workers = Number(process.env.REFRACTO_WORKERS ?? availableParallelism())
const run = connectToRun(address)
const objects = httpObjects("the farm", run.send)

const workBefore = measureProcessors()

const times = {
  machine: randomUUID(),
  started: Math.round(performance.timeOrigin),
  gotProgram: Date.now(),
  openedBrowser: 0,
  gotStorybook: 0
}

try {
  await capture()
  process.exit(0)
} catch (error) {
  await run.sayProblem(error instanceof Error ? (error.stack ?? error.message) : String(error)).catch(() => undefined)
  process.exit(1)
}

async function capture() {
  const preparing = prepare()
  const { session, environment } = await openSession(localRunner({ workersPerBrowser: workers }))
  times.openedBrowser = Date.now()

  const description: MachineDescription = {
    environment,
    rendererId: process.env.REFRACTO_RENDERER ?? "unknown",
    workers
  }

  await run.sayReady(JSON.stringify(description))
  const { axeVersion, readSiteFile, readSource, ...settings } = await preparing
  const taken = new Map<string, { id: number; startedStory: number }>()

  await captureStories({
    ...settings,
    session,
    readSiteFile,
    readSource,
    accessibility: axeVersion
      ? {
          axe: { version: axeVersion, source: await readFile(new URL("axe.js", import.meta.url)) },
          cache: objectCache(objects, `checks/${settings.stabilizers.id.slice(0, 8)}`)
        }
      : null,
    blobs: imagesIn(objects),
    workers,
    async next() {
      const task = await run.next()
      const story: PlannedStory | null = task && JSON.parse(task.text)

      if (task && story) {
        taken.set(story.identity.key, { id: task.id, startedStory: Date.now() })
      }

      return story
    },
    onCaptured({ readTrace, requestedFiles, result }) {
      const { id, startedStory } = taken.get(result.key)!

      const answer: MachineAnswer = {
        result,
        trace: readTrace(),
        requestedFiles,
        times: { ...times, startedStory, finishedStory: Date.now(), processor: measureProcessors() - workBefore }
      }

      run.answer(id, JSON.stringify(answer))
    }
  })
}

/** Gets the Storybook while the browser starts. */
async function prepare() {
  const preparation = await run.waitForPreparation()
  const settings: MachineSettings = JSON.parse(preparation.settings)
  const files = await objects.read(fileKey(preparation.files))

  if (!files) {
    throw new Error("The farm has lost this run's Storybook.")
  }

  const storybook = await unpackStorybook(files.bytes)
  times.gotStorybook = Date.now()

  return { ...settings, ...storybook }
}

/** Adds up how long each processor has worked since the machine started. */
function measureProcessors(): number {
  return sumBy(cpus(), ({ times }) => times.user + times.nice + times.sys + times.irq)
}
