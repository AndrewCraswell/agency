import { writeFile } from "node:fs/promises"
import path from "node:path"
import { parseArgs } from "node:util"
import { sum, sumBy } from "es-toolkit"
import { localFiles } from "../src/adapters/localFiles.ts"
import { localRunner } from "../src/adapters/localRunner.ts"
import { selectedBrowsers } from "../src/contracts/browserModes.ts"
import type { FarmSession } from "../src/contracts/captureFarm.ts"
import { parseKey, type CaptureMode } from "../src/contracts/captureMode.ts"
import { applyDecisions } from "../src/engine/decisions.ts"
import type { MachineAnswer, MachineTimes } from "../src/engine/farmCrew.ts"
import { summarizeRun } from "../src/engine/gate.ts"
import { runStorybook } from "../src/engine/run.ts"
import { CAPTURE_STEPS } from "../src/engine/stepTimes.ts"
import { type SavedCaptures, type SavedStory, captureTables } from "../src/engine/storySelection.ts"
import { farmAt } from "../src/farm/farmAt.ts"
import { readMachineProgram } from "../src/farm/machineProgram.ts"
import { readCaptures, writeCaptures } from "../src/project/capturesFile.ts"
import { loadConfig } from "../src/project/config.ts"
import { joinRun } from "../src/slicedRun.ts"
import { createSpool } from "../src/spool.ts"

/*
 * Times a run on a farm, and shows what it waited for. Compares with this project's approved pictures.
 *
 *   REFRACTO_FARM=https://… REFRACTO_FARM_KEY=… node benchmark/farm.ts --build-dir .refracto/storybook --machines 25
 *
 * `--early 5` asks for the machines 5 seconds before the Storybook is there, as in a run that builds it first.
 * `--modes project` runs the actual modes and browsers from the current folder's Refracto config.
 * `--modes 7` captures every story in 7 sizes and color schemes, to see how a large project does. `--project shop` is for
 * another project's Storybook. The first run of either approves its own pictures. `--save answers.json` keeps what the machines answered.
 *
 * `--changed 5` captures only what can have changed since the last run without it, as `refracto run --only-changed` does. It
 * counts 5% of the stories as changed.
 */

/** The ID of the project whose approved pictures are in this repository. */
const OWN = "refracto"

const { values } = parseArgs({
  options: {
    "build-dir": { type: "string", default: ".refracto/storybook" },
    machines: { type: "string", default: "200" },
    seconds: { type: "string", default: "30" },
    early: { type: "string", default: "0" },
    checks: { type: "boolean", default: true },
    modes: { type: "string", default: "1" },
    project: { type: "string", default: OWN },
    changed: { type: "string" },
    save: { type: "string" }
  },
  allowNegative: true
})

const farm = farmAt({
  address: process.env.REFRACTO_FARM ?? "",
  key: process.env.REFRACTO_FARM_KEY,
  organization: "betterapps",
  project: values.project
})

const useProject = values.modes === "project"

if (!useProject && !/^[1-9]\d*$/.test(values.modes)) {
  throw new Error("Use --modes project or give a positive number of modes.")
}

const modes = useProject
  ? (await loadConfig(process.cwd())).modes
  : Object.fromEntries(
      Array.from({ length: Number(values.modes) }, (_value, index): [string, CaptureMode] => [
        index === 0 ? "default" : `size-${index}`,
        { viewport: { width: 1280 - index * 20, height: 800 }, colorScheme: index % 2 === 0 ? "light" : "dark" }
      ])
    )

const browsers = selectedBrowsers(modes)
const program = await readMachineProgram(browsers)

const asked = Date.now()
const answers: (Pick<MachineAnswer, "result" | "stepTimes" | "times"> & { at: number; bytes: number })[] = []
const marks: Record<string, number> = {}

const session = watch(
  await farm.open({
    machines: Number(values.machines),
    targetMs: Number(values.seconds) * 1000,
    isPartial: values.changed !== undefined,
    program
  })
)

const approvesItself = useProject || values.project !== OWN || Number(values.modes) > 1

const pictures = path.join(
  import.meta.dirname,
  ".generated",
  "farm",
  ...(values.project === OWN ? [] : [values.project]),
  ...(useProject ? ["project-modes"] : [])
)

const records = localFiles(approvesItself ? { baselines: pictures } : {})
const capturesDir = path.join(`${pictures}-captures`, values.modes)
using previous = createSpool()
const since = values.changed && (await readCaptures(capturesDir, captureTables(previous)))

await new Promise((resolve) => setTimeout(resolve, Math.max(0, Number(values.early) * 1000 - (Date.now() - asked))))

const began = Date.now()

const run = await runStorybook({
  project: values.project,
  branch: "main",
  commit: "benchmark",
  title: null,
  author: null,
  projectDir: process.cwd(),
  buildDir: path.resolve(values["build-dir"]),
  modes,
  timeoutMs: 30_000,
  stabilizers: {},
  accessibility: values.checks,
  accessibilityCacheDir: null,
  runner: localRunner(),
  farm: session,
  blobs: farm.images,
  records: { ...records, saveRun: async () => undefined },
  ...(since && { onlyChangedSince: changeStories(since, Number(values.changed)) }),
  onStart: ({ reason, total }) => {
    if (reason) {
      console.warn(`Captures all ${total}, because ${reason}`)
    }
  },
  async onFinish(slices, captures) {
    // Runs with `--changed` have made-up changes, so the next one can't compare with them.
    if (captures && !values.changed) {
      await writeCaptures(capturesDir, captures)
    }

    return joinRun(slices)
  }
})

report()

if (approvesItself && summarizeRun(run).new > 0) {
  const decisions = run.results
    .filter(({ baseline }) => baseline === null)
    .map(({ key }) => ({ key, part: "image", decision: "accepted" }) as const)

  const { project, branch, commit, environment } = run
  await records.updateBaselines({ project, branch, commit, environment }, applyDecisions(run, decisions).changes)
}

if (values.save) {
  await writeFile(values.save, JSON.stringify(answers))
}

/** Makes this share of the stories look as if a file that they load had changed. They are spread over the whole Storybook. */
function changeStories(captures: SavedCaptures, percent: number): SavedCaptures {
  const ids = [...new Set([...captures.stories.keys()].map((key) => parseKey(key).storyId))]
  const isChanged = (index: number) => Math.floor((index * percent) / 100) < Math.floor(((index + 1) * percent) / 100)
  const changed = new Set(ids.filter((_id, index) => isChanged(index)))

  const stories = previous.table<SavedStory>()

  for (const [key, story] of captures.stories.entries()) {
    stories.set(
      key,
      changed.has(parseKey(key).storyId) ? { ...story, fingerprint: `changed ${story.fingerprint}` } : story
    )
  }

  return { ...captures, stories }
}

/** Notes when each step of a run starts and ends. */
function watch(opened: FarmSession): FarmSession {
  const note = (name: string) => void (marks[name] ??= Date.now())

  // Measure readiness even when a simulated Storybook build delays the first capture.
  const ready = opened.waitForMachine().then((description) => {
    note("first machine ready")

    return description
  })

  // The run awaits this same promise after its build delay.
  ready.catch(() => undefined)

  return {
    ...opened,
    waitForMachine: () => ready,
    async prepare(preparation) {
      note("Storybook packed")
      await opened.prepare(preparation)
      note("Storybook sent")
    },
    async share(tasks, more) {
      note("work shared")

      return watchAnswers(await opened.share(tasks, more), note)
    },
    close: () => opened.close().finally(() => note("closed"))
  }
}

async function* watchAnswers(texts: AsyncIterable<string>, note: (name: string) => void): AsyncGenerator<string> {
  for await (const text of texts) {
    const { result, stepTimes, times }: MachineAnswer = JSON.parse(text)
    answers.push({ result, stepTimes, times, at: Date.now(), bytes: text.length })
    note("first answer")
    yield text
  }

  note("last answer")
}

/** Shows how long each step took, as someone with a clock would see it. */
function report() {
  // The two clocks differ. No answer can arrive before it was sent, so the fastest one shows by how much.
  const ahead = Math.min(...answers.map(({ times, at }) => at - times.finishedStory))
  const machines = [...Map.groupBy(answers, ({ times }) => times.machine).values()]
  const first = machines.map((list) => list[0]!.times)
  const { unchanged, changed, failed, new: added } = summarizeRun(run)
  const time = (marks["last answer"]! - began) / 1000
  const lastFinished = Math.max(...answers.map(({ times }) => times.finishedStory)) + ahead
  const firstStarted = Math.min(...answers.map(({ times }) => times.startedStory)) + ahead

  console.warn(`${answers.length} screenshots on ${machines.length} of ${values.machines} machines`)
  console.warn(`unchanged ${unchanged}, changed ${changed}, new ${added}, failed ${failed}`)
  console.warn(
    `WALL CLOCK, finished Storybook to last result: ${time.toFixed(2)} s, ${(answers.length / time).toFixed(0)} per second`
  )

  const line = (name: string, list: number[], unit = "s") => {
    const sorted = list.toSorted((a, b) => a - b)
    const at = (share: number) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * share))] ?? 0
    const digits = unit === "s" ? 2 : 0

    console.warn(
      `  ${name.padEnd(46)} median ${at(0.5).toFixed(digits)}  p95 ${at(0.95).toFixed(digits)}  max ${at(1).toFixed(digits)} ${unit}`
    )
  }

  const between = (from: keyof MachineTimes, to: keyof MachineTimes) =>
    first.flatMap((times) => (times[to] === 0 ? [] : [(Number(times[to]) - Number(times[from])) / 1000]))

  console.warn("Once per machine, while the Storybook is built:")
  line(
    "machine starts, from asking",
    first.map(({ started }) => (started + ahead - asked) / 1000)
  )
  line("loads the program and Playwright", between("started", "gotProgram"))
  line("opens browsers and draws test pages", between("gotProgram", "openedBrowser"))
  line("warms up", between("openedBrowser", "warmedUp"))

  console.warn("Once per run:")

  const once = (name: string, from: number, to: number) =>
    console.warn(`  ${name.padEnd(46)} ${((to - from) / 1000).toFixed(2)} s`)

  console.warn(`  Requested browsers: ${browsers.join(", ")}`)
  once("farm request to first machine ready", asked, marks["first machine ready"]!)
  once("farm request to first screenshot result", asked, marks["first answer"]!)
  once("packs the Storybook", began, marks["Storybook packed"]!)
  once("sends it", marks["Storybook packed"]!, marks["Storybook sent"]!)
  once("until the first story starts", marks["Storybook sent"]!, firstStarted)
  once("captures", firstStarted, lastFinished)
  once("the last result comes back", lastFinished, marks["last answer"]!)
  once("closes the machines", marks["last answer"]!, marks.closed!)

  console.warn("Once per screenshot, in milliseconds. Pages work side by side, so machines share this:")
  CAPTURE_STEPS.forEach((step) =>
    line(
      step,
      answers.map(({ stepTimes }) => stepTimes[step] ?? 0),
      "ms"
    )
  )
  const took = answers.map(({ times }) => times.finishedStory - times.startedStory)
  line("all of it", took, "ms")
  line(
    "result comes back",
    answers.map(({ times, at }) => at - times.finishedStory - ahead),
    "ms"
  )
  line(
    "farm answers a machine",
    answers.map(({ times }) => times.roundTripMs),
    "ms"
  )

  const pages = sumBy(machines, ([first]) => first?.times.pages ?? 0)
  const work = sumBy(machines, (list) => Math.max(...list.map(({ times }) => times.processor)) / 1000)
  console.warn("How busy the machines were:")
  console.warn(
    `  pages busy for ${((sum(took) / pages / (lastFinished - firstStarted)) * 100).toFixed(0)}% of the capturing`
  )
  console.warn(`  processors: ${work.toFixed(0)} s in all, ${(work / answers.length).toFixed(2)} s per screenshot`)
  line(
    "screenshots per machine",
    machines.map((list) => list.length),
    ""
  )
  line(
    "size of a result",
    answers.map(({ bytes }) => bytes),
    "bytes"
  )
}
