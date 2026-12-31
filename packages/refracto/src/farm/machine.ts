import { randomUUID } from "node:crypto"
import { readFile } from "node:fs/promises"
import { availableParallelism, cpus, freemem } from "node:os"
import { sumBy } from "es-toolkit"
import { localRunner } from "../adapters/localRunner.ts"
import { imagesIn } from "../adapters/objectStorage.ts"
import type { BrowserName } from "../contracts/captureRunner.ts"
import { AXE_PATH } from "../engine/accessibility.ts"
import { openBrowsers, type BrowserSessions } from "../engine/browserSession.ts"
import { captureStories, type CapturedStory, type PlannedStory } from "../engine/captureStories.ts"
import type { MachineAnswer, MachineDescription, MachineSettings, MachineTimes } from "../engine/farmCrew.ts"
import { createFileNames } from "../engine/fileNames.ts"
import { serveSite } from "../engine/siteServer.ts"
import { unpackStorybook } from "../engine/storybookPackage.ts"
import { MACHINE_SIGN_MS } from "./coordinator.ts"
import { createExtraPages } from "./extraPages.ts"
import { fileKey } from "./farmAt.ts"
import { httpObjects } from "./httpObjects.ts"
import { connectToRun } from "./machineLink.ts"
import { objectCache, type ObjectCache } from "./objectCache.ts"
import type { Room } from "./room.ts"
import type { Task } from "./taskQueue.ts"
import { waitForObject } from "./waitForObject.ts"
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
const taken = new Map<string, { task: Task; startedStory: number; isFirst: boolean; pages: number }>()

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

  const plan = await run.readPlan()
  const assigned = plan?.browsers ?? browsers
  const { sessions, environment } = await openBrowsers(localRunner({ workersPerBrowser: mostPages + 1 }), assigned)

  times.openedBrowser = Date.now()
  pages.limitTo(plan?.pages ?? surePages)

  const description: MachineDescription = {
    environment,
    rendererId: process.env.REFRACTO_RENDERER ?? "unknown",
    workers: pages.count()
  }

  await run.sayReady(JSON.stringify(description))

  const loaded = await preparing
  pages.start()
  await captureWith(sessions, loaded)
}

async function captureWith(sessions: BrowserSessions, loaded: Loaded): Promise<void> {
  const { axeVersion, ...settings } = loaded.settings
  const readSiteFile = (file: string) => loaded.storybook.readSiteFile(file)
  const axe = axeVersion && (await readFile(new URL("axe.js", import.meta.url)))
  const cache = objectCache(objects, `checks/${settings.stabilizers.id.slice(0, 8)}`)
  checks = axeVersion ? cache : null
  const site = await serveSite(readSiteFile, axe ? { [AXE_PATH]: axe } : {})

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
      next: takeTask,
      onCaptured: (story) => answer(story, loaded.fileNames)
    })
  } finally {
    await site.close()
  }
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
    isFirst: !started.has(page)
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
  const { isFirst, pages: pagesThen, startedStory, task } = taken.get(result.key)!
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
      isFirst,
      ...(stepTimes.start && { startMs: Math.round(stepTimes.start) }),
      nextMs: Math.round(ms - (stepTimes.repeat ?? 0)),
      note: checks?.keyOf(result.key)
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
  const { files: name, later, settings } = await run.waitForPreparation()
  const files = await objects.read(fileKey(name))

  if (!files) {
    throw new Error("The farm has lost this Storybook.")
  }

  const storybook = await unpackStorybook(files.bytes, async () => {
    await waitForObject(farmObjects, fileKey(later))

    return (await objects.read(fileKey(later)))?.bytes ?? null
  })

  times.gotStorybook = Date.now()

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
