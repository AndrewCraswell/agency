import { randomUUID } from "node:crypto"
import { readFile as readAxeFile } from "node:fs/promises"
import { availableParallelism, cpus } from "node:os"
import { isEqual, sumBy } from "es-toolkit"
import { localRunner } from "../adapters/localRunner.ts"
import { imagesIn } from "../adapters/objectStorage.ts"
import type { CaptureSession } from "../contracts/captureRunner.ts"
import { AXE_PATH } from "../engine/accessibility.ts"
import { openSession } from "../engine/browserSession.ts"
import { captureStories, type CapturedStory, type PlannedStory } from "../engine/captureStories.ts"
import type { MachineAnswer, MachineDescription, MachineSettings } from "../engine/farmCrew.ts"
import { takeInTurn } from "../engine/queue.ts"
import { serveSite, type SiteServer } from "../engine/siteServer.ts"
import { unpackStorybook } from "../engine/storybookPackage.ts"
import type { Preparation } from "./coordinator.ts"
import { fileKey } from "./farmAt.ts"
import { httpObjects } from "./httpObjects.ts"
import { connectToRun } from "./machineLink.ts"
import { objectCache } from "./objectCache.ts"

/*
 * What every machine of a farm runs. A run brings it along, so a farm never has to be updated for a change to Refracto. The
 * farm's image has the browser, the fonts, and Playwright.
 */

/** How many stories each page captures to warm up. The third one is about as fast as all later ones. */
const WARM_UP_STORIES = 3

/** Only this machine can reach it. The farm passes it on to the run that the machine belongs to. */
const address = process.env.REFRACTO_FARM ?? "http://farm.refracto"
const workers = Number(process.env.REFRACTO_WORKERS ?? availableParallelism())
const run = connectToRun(address)
let isPrepared = false
const taken = new Map<string, { id: number; startedStory: number }>()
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

  if (!(await captureWarm(session, preparing))) {
    await captureWith(session, await preparing, { next: takeTask })
  }
}

/**
 * Captures a few stories of the last run's Storybook, and throws the pictures away. Then it goes on with the real ones in
 * the same pages. The first pictures of a page take several times as long, because it still has to read and compile the
 * Storybook's code. A machine that waits for a Storybook to be built can do that in the meantime. Most of the code is the
 * same in the next build. Returns false if these pages can't be used for this run.
 */
async function captureWarm(session: CaptureSession, preparing: Promise<Loaded>): Promise<boolean> {
  const last = await run.readLastPreparation()
  const loaded = last && !isPrepared ? await load(last) : null

  if (!loaded) {
    return false
  }

  const warmUp = takeInTurn(loaded.settings.examples.slice(0, workers * WARM_UP_STORIES))
  let warmingUp = workers
  const { promise: isWarm, resolve: endWarmUp } = Promise.withResolvers<void>()
  let isUsable: Promise<boolean> | null = null

  await captureWith(session, loaded, {
    isReplacedLater: true,
    async next(site) {
      const identity = isPrepared || isUsable ? null : await warmUp()

      if (identity) {
        return { identity, known: null }
      }

      // No page may still show the last Storybook when the new one takes its place.
      if (!isUsable) {
        warmingUp -= 1

        if (warmingUp === 0) {
          endWarmUp()
        }

        const [prepared] = await Promise.all([preparing, isWarm])
        isUsable ??= replaceStorybook(loaded, prepared, site)
      }

      return (await isUsable) ? takeTask() : null
    }
  })

  return isUsable ?? false
}

/** Lets the pages go on with this run's Storybook. Returns false if that could change a picture. */
async function replaceStorybook(loaded: Loaded, { settings, storybook }: Loaded, site: SiteServer): Promise<boolean> {
  const { examples: _last, ...before } = loaded.settings
  const { examples: _new, ...now } = settings

  if (!isEqual(before, now) || !(await site.replaceFiles(storybook.siteFiles))) {
    return false
  }

  loaded.storybook = storybook

  return true
}

async function captureWith(
  session: CaptureSession,
  loaded: Loaded,
  { next, isReplacedLater }: { next(site: SiteServer): Promise<PlannedStory | null>; isReplacedLater?: boolean }
): Promise<void> {
  const { axeVersion, examples: _examples, ...settings } = loaded.settings
  const readFile = (file: string) => loaded.storybook.readSiteFile(file)
  const axe = await readAxeFile(new URL("axe.js", import.meta.url))
  const site = await serveSite(readFile, axeVersion ? { [AXE_PATH]: axe } : {}, { isReplacedLater })

  await captureStories({
    ...settings,
    session,
    site,
    readSiteFile: readFile,
    readSource: (file) => loaded.storybook.readSource(file),
    accessibility: axeVersion
      ? {
          axe: { version: axeVersion },
          cache: objectCache(objects, `checks/${settings.stabilizers.id.slice(0, 8)}`)
        }
      : null,
    blobs: imagesIn(objects),
    workers,
    next: () => next(site),
    onCaptured: answer
  })
}

async function takeTask(): Promise<PlannedStory | null> {
  const task = await run.next()
  const story: PlannedStory | null = task && JSON.parse(task.text)

  if (task && story) {
    taken.set(story.identity.key, { id: task.id, startedStory: Date.now() })
  }

  return story
}

function answer({ readTrace, requestedFiles, result }: CapturedStory) {
  const { id, startedStory } = taken.get(result.key)!

  const machineAnswer: MachineAnswer = {
    result,
    trace: readTrace(),
    requestedFiles,
    times: { ...times, startedStory, finishedStory: Date.now(), processor: measureProcessors() - workBefore }
  }

  run.answer(id, JSON.stringify(machineAnswer))
}

interface Loaded {
  settings: MachineSettings
  storybook: Awaited<ReturnType<typeof unpackStorybook>>
}

/** Gets the Storybook while the browser starts. */
async function prepare(): Promise<Loaded> {
  const preparation = await run.waitForPreparation()
  isPrepared = true
  const loaded = await load(preparation)
  times.gotStorybook = Date.now()

  return loaded
}

async function load({ files: name, settings }: Preparation): Promise<Loaded> {
  const files = await objects.read(fileKey(name))

  if (!files) {
    throw new Error("The farm has lost this Storybook.")
  }

  return { settings: JSON.parse(settings), storybook: await unpackStorybook(files.bytes) }
}

/** Adds up how long each processor has worked since the machine started. */
function measureProcessors(): number {
  return sumBy(cpus(), ({ times }) => times.user + times.nice + times.sys + times.irq)
}
