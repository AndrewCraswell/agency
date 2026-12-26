import { writeFile } from "node:fs/promises"
import path from "node:path"
import { parseArgs } from "node:util"
import { sumBy } from "es-toolkit"
import { localFiles } from "../src/adapters/localFiles.ts"
import { localRunner } from "../src/adapters/localRunner.ts"
import type { FarmSession } from "../src/contracts/captureFarm.ts"
import type { CaptureMode } from "../src/contracts/captureMode.ts"
import type { StoryResult } from "../src/contracts/runRecord.ts"
import { applyDecisions } from "../src/engine/decisions.ts"
import type { MachineAnswer, MachineTimes } from "../src/engine/farmCrew.ts"
import { summarizeRun } from "../src/engine/gate.ts"
import { runStorybook } from "../src/engine/run.ts"
import { farmAt } from "../src/farm/farmAt.ts"
import { readMachineProgram } from "../src/farm/machineProgram.ts"

/*
 * Times a run on a farm, and shows what it waited for. Compares with this project's approved pictures.
 *
 *   REFRACTO_FARM=https://… REFRACTO_FARM_KEY=… node benchmark/farm.ts --build-dir .refracto/storybook --machines 25
 *
 * `--early 5` asks for the machines 5 seconds before the Storybook is there, as in a run that builds it first.
 * `--modes 7` captures every story in 7 sizes and color schemes, to see how a large project does. The first such run approves
 * its own pictures. `--save answers.json` keeps what the machines answered.
 */

const { values } = parseArgs({
  options: {
    "build-dir": { type: "string", default: ".refracto/storybook" },
    machines: { type: "string", default: "25" },
    early: { type: "string", default: "0" },
    checks: { type: "boolean", default: true },
    modes: { type: "string", default: "1" },
    save: { type: "string" }
  },
  allowNegative: true
})

const farm = farmAt({ address: process.env.REFRACTO_FARM ?? "", key: process.env.REFRACTO_FARM_KEY })
const program = await readMachineProgram()

// Opens the connection, so that the first request isn't slower than in a run that has one already.
await farm.images.read("0".repeat(64))

const asked = Date.now()
const answers: { result: StoryResult; times: MachineTimes; at: number; bytes: number }[] = []
const marks: Record<string, number> = {}
const session = watch(await farm.open({ project: "@better-apps/refracto", machines: Number(values.machines), program }))

const modes = Object.fromEntries(
  Array.from({ length: Number(values.modes) }, (_value, index): [string, CaptureMode] => [
    index === 0 ? "default" : `size-${index}`,
    { viewport: { width: 1280 - index * 20, height: 800 }, colorScheme: index % 2 === 0 ? "light" : "dark" }
  ])
)

const isLarge = Number(values.modes) > 1
const records = localFiles(isLarge ? { baselines: path.join(import.meta.dirname, ".generated", "farm") } : {})

await new Promise((resolve) => setTimeout(resolve, Math.max(0, Number(values.early) * 1000 - (Date.now() - asked))))

const began = Date.now()

const run = await runStorybook({
  project: "@better-apps/refracto",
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
  records: { ...records, saveRun: async () => undefined }
})

report()

if (isLarge && summarizeRun(run).new > 0) {
  const decisions = run.results
    .filter(({ baseline }) => baseline === null)
    .map(({ key }) => ({ key, part: "image", decision: "accepted" }) as const)

  const { project, branch, commit, environment } = run
  await records.updateBaselines({ project, branch, commit, environment }, applyDecisions(run, decisions).changes)
}

if (values.save) {
  await writeFile(values.save, JSON.stringify(answers))
}

/** Notes when each step of a run ends. */
function watch(opened: FarmSession): FarmSession {
  const note = (name: string) => void (marks[name] ??= Date.now())

  return {
    ...opened,
    waitForMachine: () => opened.waitForMachine().finally(() => note("first machine ready")),
    prepare: (preparation) => opened.prepare(preparation).finally(() => note("Storybook sent")),
    async *share(tasks) {
      note("work shared")

      for await (const text of opened.share(tasks)) {
        const { result, times }: MachineAnswer = JSON.parse(text)
        answers.push({ result, times, at: Date.now(), bytes: text.length })
        note("first answer")
        yield text
      }

      note("last answer")
    },
    close: () => opened.close().finally(() => note("closed"))
  }
}

function report() {
  // The two clocks differ. No answer can arrive before it was sent, so the fastest one shows by how much.
  const ahead = Math.min(...answers.map(({ times, at }) => at - times.finishedStory))
  const machines = [...Map.groupBy(answers, ({ times }) => times.machine).values()]
  const first = machines.map((list) => list[0]!.times)
  const { unchanged, changed, failed, new: added } = summarizeRun(run)
  const seconds = (at: number, since = asked) => ((at - since) / 1000).toFixed(2)

  console.warn(`${answers.length} screenshots on ${machines.length} of ${values.machines} machines`)
  console.warn(`unchanged ${unchanged}, changed ${changed}, new ${added}, failed ${failed}`)
  console.warn(`from having the Storybook to the last answer: ${seconds(marks["last answer"]!, began)} s`)
  console.warn(
    Object.entries(marks)
      .map(([name, at]) => `${name} ${seconds(at)}`)
      .join(", ")
  )

  const show = (name: string, list: number[], unit = "s") => {
    const sorted = list.toSorted((a, b) => a - b)

    const at = (share: number) =>
      (sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * share))] ?? 0).toFixed(2)

    console.warn(`${name.padEnd(44)} median ${at(0.5)}  p95 ${at(0.95)}  max ${at(1)} ${unit}`)
  }

  const between = (from: keyof MachineTimes, to: keyof MachineTimes) =>
    first.map((times) => (Number(times[to]) - Number(times[from])) / 1000)

  show(
    "machine started, from asking",
    first.map(({ started }) => (started + ahead - asked) / 1000)
  )
  show("got the program", between("started", "gotProgram"))
  show("opened the browser and drew the test page", between("gotProgram", "openedBrowser"))
  show(
    "got the Storybook, from asking",
    first.map(({ gotStorybook }) => (gotStorybook + ahead - asked) / 1000)
  )
  show("first story", between("startedStory", "finishedStory"))
  show(
    "each story",
    answers.map(({ times }) => (times.finishedStory - times.startedStory) / 1000)
  )
  show(
    "way back",
    answers.map(({ times, at }) => (at - times.finishedStory - ahead) / 1000)
  )
  show(
    "size of an answer",
    answers.map(({ bytes }) => bytes / 1000),
    "KB"
  )
  show(
    "stories per machine",
    machines.map((list) => list.length),
    ""
  )
  const work = sumBy(machines, (list) => Math.max(...list.map(({ times }) => times.processor)) / 1000)
  console.warn(
    `processors worked for ${work.toFixed(0)} s in all, ${(work / answers.length).toFixed(2)} s per screenshot`
  )
  show(
    "processor per story",
    machines.map((list) => Math.max(...list.map(({ times }) => times.processor)) / 1000 / list.length)
  )
}
