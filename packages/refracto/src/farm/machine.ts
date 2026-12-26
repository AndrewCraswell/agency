import { randomUUID } from "node:crypto"
import { readFile as readAxeFile } from "node:fs/promises"
import { availableParallelism, cpus, freemem, totalmem } from "node:os"
import { isEqual, sumBy } from "es-toolkit"
import { localRunner } from "../adapters/localRunner.ts"
import { imagesIn } from "../adapters/objectStorage.ts"
import type { CaptureSession } from "../contracts/captureRunner.ts"
import { AXE_PATH } from "../engine/accessibility.ts"
import { openSession } from "../engine/browserSession.ts"
import { captureStories, type CapturedStory, type PlannedStory } from "../engine/captureStories.ts"
import type { MachineAnswer, MachineDescription, MachineSettings, MachineTimes } from "../engine/farmCrew.ts"
import { createFileNames } from "../engine/fileNames.ts"
import { serveSite, type SiteServer } from "../engine/siteServer.ts"
import { unpackStorybook } from "../engine/storybookPackage.ts"
import type { Preparation } from "./coordinator.ts"
import { createExtraPages } from "./extraPages.ts"
import { fileKey } from "./farmAt.ts"
import { httpObjects } from "./httpObjects.ts"
import { connectToRun } from "./machineLink.ts"
import { hasMostlyNewCode } from "./newCode.ts"
import { objectCache, type ObjectCache } from "./objectCache.ts"
import type { Room } from "./room.ts"
import { createWarmUp } from "./warmUp.ts"
import { writeBehind } from "./writeBehind.ts"

/*
 * What every machine of a farm runs. A run brings it along, so a farm never has to be updated for a change to Refracto. The
 * farm's image has the browser, the fonts, and Playwright.
 */

/** Only this machine can reach it. The farm passes it on to the run that the machine belongs to. */
const address = process.env.REFRACTO_FARM ?? "http://farm.refracto"

const run = connectToRun(address, {
  onTasks: (tasks) => tasks.forEach(({ note }) => note && checks?.expect(note)),
  pages: () => pages.count(),
  isWarmUpUseless: () => isWarmUpUseless
})

const mostPages = Number(process.env.REFRACTO_PAGES ?? availableParallelism())

/** Two of a cloud's processors are usually one real one, so only half of the pages can always work at full speed. */
const surePages = Math.ceil(mostPages / 2)
const pages = createExtraPages({ usual: surePages, most: mostPages, measure: measureRoom })
let isPrepared = false
let isWarmUpUseless = false
const taken = new Map<string, { id: number; startedStory: number; isFirst: boolean }>()

/** The pages that have had a story of this run. */
const started = new Set<number>()
const { objects, whenWritten } = writeBehind(httpObjects("the farm", run.send))
let checks: ObjectCache | null = null

const workBefore = measureRoom().worked

const times: Omit<MachineTimes, "pages" | "startedStory" | "finishedStory" | "roundTripMs" | "processor"> = {
  machine: randomUUID(),
  started: Math.round(performance.timeOrigin),
  gotProgram: Date.now(),
  openedBrowser: 0,
  warmedUp: 0,
  load: null,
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
  const { session, environment } = await openSession(localRunner({ workersPerBrowser: mostPages }))
  times.openedBrowser = Date.now()

  const description: MachineDescription = {
    environment,
    rendererId: process.env.REFRACTO_RENDERER ?? "unknown",
    workers: surePages
  }

  await run.sayReady(JSON.stringify(description))

  if (!(await captureWarm(session, preparing))) {
    const loaded = await preparing
    pages.start()
    await captureWith(session, loaded, { next: async (_site, page) => takeTask(page) })
  }
}

/**
 * Captures a few stories of the last run's Storybook, and throws the pictures away. Then it goes on with the real ones in
 * the same pages. The first pictures of a page take several times as long, because it still has to read and compile the
 * Storybook's code. A machine that waits for a Storybook to be built can do that in the meantime. Most of the code is the
 * same in the next build. If it isn't, a warm-up that still runs would only keep the machine from starting with the new one.
 * Returns false if these pages can't be used for this run.
 */
async function captureWarm(session: CaptureSession, preparing: Promise<Loaded>): Promise<boolean> {
  const last = await run.readLastPreparation()
  // The farm may have cleaned up the last Storybook since then.
  const loaded = last && !isPrepared ? await load(last).catch(() => null) : null

  // Another version of Refracto can have packed it in another way.
  if (!loaded || !Array.isArray(loaded.settings.examples)) {
    return false
  }

  const warmUp = createWarmUp({
    stories: loaded.settings.examples,
    sure: surePages,
    isOver: preparing,
    measure: measureRoom
  })

  let warmingUp = mostPages
  let isGivenUp = false

  // Without a browser, all that the pages were doing ends at once. The next one to connect gets a new browser.
  const pagesToWarm: CaptureSession = {
    ...session,
    connect: () => (isGivenUp ? Promise.reject(new Error("The warm-up is over.")) : session.connect())
  }

  const giveUpIfUseless = async ({ storybook }: Loaded) => {
    if (hasMostlyNewCode(storybook.siteFiles, loaded.storybook.siteFiles)) {
      isWarmUpUseless = warmUp.isSlow()
      isGivenUp = warmingUp > 0
      await (isGivenUp && session.close())
    }
  }

  preparing.then(giveUpIfUseless).catch(() => undefined)
  const { promise: isWarm, resolve: endWarmUp } = Promise.withResolvers<void>()
  let isUsable: Promise<boolean> | null = null

  const capturing = captureWith(pagesToWarm, loaded, {
    isReplacedLater: true,
    async next(site, page) {
      const identity = isUsable ? null : await warmUp.next(page)

      if (identity) {
        return { identity, known: null }
      }

      // No page may still show the last Storybook when the new one takes its place.
      if (!isUsable) {
        warmingUp -= 1

        if (warmingUp === 0) {
          times.warmedUp = Date.now()
          times.load = warmUp.load()

          if (await warmUp.hasRoom()) {
            pages.add()
          }

          endWarmUp()
        }

        const [prepared] = await Promise.all([preparing, isWarm])

        if (!isUsable) {
          pages.start(warmUp.startMs())
          isUsable = replaceStorybook(loaded, prepared, site)
        }
      }

      return (await isUsable) ? takeTask(page) : null
    }
  })

  try {
    await capturing
  } catch (error) {
    // This run's stories can be lost by now. Before that, only the warm-up was.
    if (await Promise.resolve(isUsable).catch(() => false)) {
      throw error
    }

    return false
  }

  return isUsable ?? false
}

/** Lets the pages go on with this run's Storybook. Returns false if that could change a picture. */
async function replaceStorybook(
  loaded: Loaded,
  { fileNames, settings, storybook }: Loaded,
  site: SiteServer
): Promise<boolean> {
  const { examples: _last, ...before } = loaded.settings
  const { examples: _new, ...now } = settings

  if (!isEqual(before, now) || !(await site.replaceFiles(storybook.siteFiles))) {
    return false
  }

  Object.assign(loaded, { storybook, fileNames })

  return true
}

async function captureWith(
  session: CaptureSession,
  loaded: Loaded,
  options: { next(this: void, site: SiteServer, page: number): Promise<PlannedStory | null>; isReplacedLater?: boolean }
): Promise<void> {
  const { next, isReplacedLater } = options
  const { axeVersion, examples: _examples, ...settings } = loaded.settings
  const readFile = (file: string) => loaded.storybook.readSiteFile(file)
  const axe = await readAxeFile(new URL("axe.js", import.meta.url))
  const cache = objectCache(objects, `checks/${settings.stabilizers.id.slice(0, 8)}`)
  checks = axeVersion ? cache : null
  const site = await serveSite(readFile, axeVersion ? { [AXE_PATH]: axe } : {}, { isReplacedLater })

  await captureStories({
    ...settings,
    session,
    site,
    readSiteFile: readFile,
    readSource: (file) => loaded.storybook.readSource(file),
    accessibility: axeVersion ? { axe: { version: axeVersion }, cache } : null,
    blobs: imagesIn(objects),
    workers: mostPages,
    next: (page) => next(site, page),
    onCaptured: (story) => answer(story, loaded.fileNames)
  })
}

/** Waits until a page can take part, and returns its next story. */
async function takeTask(page: number): Promise<PlannedStory | null> {
  const task = (await pages.isWanted(page)) ? await run.next() : null

  if (!task) {
    pages.end()

    return null
  }

  const story: PlannedStory = JSON.parse(task.text)
  taken.set(story.identity.key, { id: task.id, startedStory: Date.now(), isFirst: !started.has(page) })
  started.add(page)

  return story
}

/** Sends an answer once its pictures are saved. The page doesn't wait for that. */
function answer({ readTrace, requestedFiles, result, stepTimes }: CapturedStory, { shorten }: FileNames) {
  const { id, isFirst, startedStory } = taken.get(result.key)!
  const finishedStory = Date.now()
  const ms = finishedStory - startedStory
  const trace = readTrace()

  pages.review(ms)

  const machineAnswer: MachineAnswer = {
    result,
    trace: { ...trace, files: shorten(trace.files) },
    requestedFiles: shorten(requestedFiles),
    stepTimes,
    times: {
      ...times,
      pages: pages.count(),
      startedStory,
      finishedStory,
      roundTripMs: run.roundTripMs(),
      processor: measureRoom().worked - workBefore
    }
  }

  run.answer(id, JSON.stringify(machineAnswer), {
    isSaved: whenWritten(),
    // The next run probably captures the story once, because its look is approved by then.
    report: { ms, isFirst, nextMs: Math.round(ms - (stepTimes.repeat ?? 0)), note: checks?.keyOf(result.key) }
  })
}

type FileNames = ReturnType<typeof createFileNames>

interface Loaded {
  settings: MachineSettings
  storybook: Awaited<ReturnType<typeof unpackStorybook>>
  fileNames: FileNames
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

  const storybook = await unpackStorybook(files.bytes)

  return { settings: JSON.parse(settings), storybook, fileNames: createFileNames(storybook.siteFiles.keys()) }
}

function measureRoom(): Room {
  const worked = sumBy(cpus(), ({ times }) => times.user + times.nice + times.sys + times.irq)

  return {
    worked,
    all: worked + sumBy(cpus(), ({ times }) => times.idle),
    freeMemory: freemem(),
    allMemory: totalmem()
  }
}
