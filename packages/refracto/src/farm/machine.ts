import { randomUUID } from "node:crypto"
import { readFile } from "node:fs/promises"
import { availableParallelism, cpus, freemem } from "node:os"
import { isEqual, sumBy } from "es-toolkit"
import { localRunner } from "../adapters/localRunner.ts"
import { imagesIn } from "../adapters/objectStorage.ts"
import { selectedBrowsers } from "../contracts/browserModes.ts"
import type { BrowserName } from "../contracts/captureRunner.ts"
import { AXE_PATH } from "../engine/accessibility.ts"
import { openBrowsers, type BrowserSessions } from "../engine/browserSession.ts"
import { captureStories, type CapturedStory, type PlannedStory } from "../engine/captureStories.ts"
import type { MachineAnswer, MachineDescription, MachineSettings, MachineTimes } from "../engine/farmCrew.ts"
import { createFileNames } from "../engine/fileNames.ts"
import { serveSite, type SiteServer } from "../engine/siteServer.ts"
import { unpackStorybook } from "../engine/storybookPackage.ts"
import { MACHINE_SIGN_MS, type MachinePlan, type Preparation } from "./coordinator.ts"
import { createExtraPages } from "./extraPages.ts"
import { fileKey } from "./farmAt.ts"
import { httpObjects } from "./httpObjects.ts"
import { connectToRun } from "./machineLink.ts"
import { hasMostlyNewCode } from "./newCode.ts"
import { objectCache, type ObjectCache } from "./objectCache.ts"
import type { Room } from "./room.ts"
import type { PageBefore, Task } from "./taskQueue.ts"
import { waitForObject } from "./waitForObject.ts"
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
  pages: () => pages.count()
})

const mostPages = Number(process.env.REFRACTO_PAGES ?? availableParallelism())

/** Two of a cloud's processors are usually one real one, so only half of the pages can always work at full speed. */
const surePages = Math.ceil(mostPages / 2)
const pages = createExtraPages({ usual: surePages, most: mostPages, measure: measureRoom })
let isPrepared = false

/** The pages that captured a story of the last run's Storybook, and how long the first one took if they went on after that. */
const warmedUp = new Set<number>()
let warmUp: { coldMs: number | null } | null = null
const taken = new Map<string, { task: Task; startedStory: number; before?: PageBefore; pages: number }>()

/** The tasks that this machine does once more, because its browser had failed with several pages at once. */
const retried = new Set<number>()

/** The pages that have had a story of this run. */
const started = new Set<number>()

/** Unlike `objects`, it says whether a file is there. */
const farmObjects = httpObjects("the farm", run.send)
const { objects, whenWritten } = writeBehind(farmObjects)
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

setInterval(run.sayAlive, MACHINE_SIGN_MS).unref()

try {
  await capture()
  process.exit(0)
} catch (error) {
  await run.sayProblem(error instanceof Error ? (error.stack ?? error.message) : String(error)).catch(() => undefined)
  process.exit(1)
}

async function capture() {
  const preparing = prepare()

  const browsers: BrowserName[] = JSON.parse(await readFile(new URL("browsers.json", import.meta.url), "utf8"))

  const [{ sessions, environment }, plan] = await Promise.all([
    openBrowsers(localRunner({ workersPerBrowser: mostPages + 1 }), browsers),
    run.readPlan()
  ])

  times.openedBrowser = Date.now()
  pages.limitTo(plan?.pages ?? surePages)

  const description: MachineDescription = {
    environment,
    rendererId: process.env.REFRACTO_RENDERER ?? "unknown",
    workers: pages.count()
  }

  await run.sayReady(JSON.stringify(description))

  if (!(plan && (await captureWarm(sessions, preparing, plan, browsers)))) {
    const loaded = await preparing
    pages.start()
    await captureWith(sessions, loaded, { next: async (_site, page) => takeTask(page) })
  }
}

/**
 * Captures a few stories of the last run's Storybook, and throws the pictures away. Then it goes on with the real ones in
 * the same pages. The first pictures of a page take several times as long, because it still has to read and compile the
 * Storybook's code. A machine that waits for a Storybook to be built can do that in the meantime. Most of the code is the
 * same in the next build. If it isn't, a warm-up that still runs would only keep the machine from starting with the new one.
 * If it is, waiting for the warm-up is worth no more than starting again would cost.
 * Returns false if these pages can't be used for this run.
 */
async function captureWarm(
  sessions: BrowserSessions,
  preparing: Promise<Loaded>,
  { coldMs, last, runMs }: MachinePlan,
  browsers: readonly BrowserName[]
): Promise<boolean> {
  // The farm may have cleaned up the last Storybook since then.
  const loaded = last && !isPrepared ? await load(last, { isComplete: true }).catch(() => null) : null

  // Another version of Refracto can have packed it in another way.
  if (
    !loaded ||
    !Array.isArray(loaded.settings.examples) ||
    !loaded.settings.modes ||
    !isEqual(selectedBrowsers(loaded.settings.modes), browsers)
  ) {
    return false
  }

  const stories = createWarmUp({
    stories: loaded.settings.examples,
    sure: pages.count(),
    idle: pages.idle,
    runMs,
    isOver: preparing,
    measure: measureRoom
  })

  let warmingUp = mostPages
  let isGivenUp = false

  // Without a browser, all that the pages were doing ends at once. The next one to connect gets a new browser.
  const pagesToWarm: BrowserSessions = {
    ...sessions,
    forBrowser(browser) {
      const session = sessions.forBrowser(browser)

      return {
        ...session,
        connect: () => (isGivenUp ? Promise.reject(new Error("The warm-up is over.")) : session.connect())
      }
    }
  }

  const giveUpIfUseless = async ({ storybook }: Loaded) => {
    if (!hasMostlyNewCode(storybook.siteFiles, loaded.storybook.siteFiles)) {
      await new Promise((resolve) => setTimeout(resolve, coldMs ?? stories.ageMs()))
    }

    isGivenUp = warmingUp > 0
    await (isGivenUp && sessions.close())
  }

  preparing.then(giveUpIfUseless).catch(() => undefined)
  const { promise: isWarm, resolve: endWarmUp } = Promise.withResolvers<void>()
  let isUsable: Promise<boolean> | null = null

  const capturing = captureWith(pagesToWarm, loaded, {
    isReplacedLater: true,
    async next(site, page) {
      const identity = isUsable ? null : await stories.next(page)

      if (identity) {
        warmedUp.add(page)

        return { identity, known: null }
      }

      // No page may still show the last Storybook when the new one takes its place.
      if (!isUsable) {
        warmingUp -= 1

        if (warmingUp === 0) {
          times.warmedUp = Date.now()
          times.load = stories.load()

          if (await stories.hasRoom()) {
            pages.add()
          }

          endWarmUp()
        }

        const [prepared] = await Promise.all([preparing, isWarm])

        if (!isUsable) {
          const coldMs = stories.startMs()
          pages.start(coldMs)
          isUsable = replaceStorybook(loaded, prepared, site)
          warmUp = (await isUsable) ? { coldMs } : null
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

    // From now on the browser is there for this run's stories, so nothing may close it to end the warm-up.
    warmingUp = 0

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

  if (!isEqual(before, now) || !(await site.replaceFiles(storybook.siteFiles, storybook.readSiteFile))) {
    return false
  }

  Object.assign(loaded, { storybook, fileNames })

  return true
}

async function captureWith(
  sessions: BrowserSessions,
  loaded: Loaded,
  options: { next(this: void, site: SiteServer, page: number): Promise<PlannedStory | null>; isReplacedLater?: boolean }
): Promise<void> {
  const { next, isReplacedLater } = options
  const { axeVersion, examples: _examples, ...settings } = loaded.settings
  const readSiteFile = (file: string) => loaded.storybook.readSiteFile(file)
  const axe = axeVersion && (await readFile(new URL("axe.js", import.meta.url)))
  const cache = objectCache(objects, `checks/${settings.stabilizers.id.slice(0, 8)}`)
  checks = axeVersion ? cache : null
  const site = await serveSite(readSiteFile, axe ? { [AXE_PATH]: axe } : {}, { isReplacedLater })

  try {
    await captureStories({
      ...settings,
      sessions,
      site,
      readSiteFile,
      readSource: (file) => loaded.storybook.readSource(file),
      accessibility: axeVersion ? { axe: { version: axeVersion }, cache } : null,
      blobs: imagesIn(objects),
      workers: mostPages,
      next: (page) => next(site, page),
      onCaptured: (story) => answer(story, loaded.fileNames)
    })
  } finally {
    // After a warm-up that it couldn't use, the machine serves the next Storybook. Stories can show their address, so that one
    // should get the same.
    await site.close()
  }
}

/** How a page was before its first story of this run. */
function describePage(page: number): PageBefore {
  const hadWarmUp = warmedUp.has(page)
  const coldMs = warmUp?.coldMs

  return { hadWarmUp, isWarm: hadWarmUp && warmUp !== null, ...(hadWarmUp && coldMs && { coldMs }) }
}

/** Waits until a page can take part, and returns its next story. */
async function takeTask(page: number): Promise<PlannedStory | null> {
  const task = (await pages.isWanted(page)) ? await run.next() : null

  if (!task) {
    pages.end()

    return null
  }

  const story: PlannedStory = JSON.parse(task.text)

  taken.set(story.identity.key, {
    task,
    startedStory: Date.now(),
    pages: pages.count(),
    ...(!started.has(page) && { before: describePage(page) })
  })

  started.add(page)

  return story
}

/**
 * Whether the browser failed while several pages worked, which can be too much for a machine's memory. Then it's no sign yet
 * that something is wrong with the story.
 */
function wasTooMuch({ outcome }: CapturedStory["result"], task: Task, pagesThen: number): boolean {
  return outcome.status === "failed" && outcome.reason === "browser" && pagesThen > 1 && !retried.has(task.id)
}

/** Sends an answer once its pictures are saved. The page doesn't wait for that. */
function answer({ readTrace, requestedFiles, result, stepTimes }: CapturedStory, { shorten }: FileNames) {
  const { before, pages: pagesThen, startedStory, task } = taken.get(result.key)!
  const finishedStory = Date.now()
  const ms = finishedStory - startedStory
  const trace = readTrace()

  if (wasTooMuch(result, task, pagesThen)) {
    retried.add(task.id)
    pages.limitTo(1)
    run.retry(task)

    return
  }

  pages.review(ms, run.leftMs())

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

  run.answer(task.id, JSON.stringify(machineAnswer), {
    isSaved: whenWritten(),
    // The next run probably captures the story once, because its look is approved by then.
    report: {
      ms,
      isFirst: before !== undefined,
      ...(stepTimes.start && { startMs: Math.round(stepTimes.start) }),
      nextMs: Math.round(ms - (stepTimes.repeat ?? 0)),
      note: checks?.keyOf(result.key),
      ...(before && { page: before })
    }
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

/** Loads a Storybook. With `isComplete`, nobody sends any more of its files. */
async function load({ files: name, later, settings }: Preparation, { isComplete = false } = {}): Promise<Loaded> {
  const files = await objects.read(fileKey(name))

  if (!files) {
    throw new Error("The farm has lost this Storybook.")
  }

  const storybook = await unpackStorybook(files.bytes, async () => {
    if (!isComplete) {
      await waitForObject(farmObjects, fileKey(later))
    }

    return (await objects.read(fileKey(later)))?.bytes ?? null
  })

  return { settings: JSON.parse(settings), storybook, fileNames: createFileNames(storybook.siteFiles.keys()) }
}

function measureRoom(): Room {
  const worked = sumBy(cpus(), ({ times }) => times.user + times.nice + times.sys + times.irq)

  return {
    worked,
    all: worked + sumBy(cpus(), ({ times }) => times.idle),
    freeMemory: freemem()
  }
}
