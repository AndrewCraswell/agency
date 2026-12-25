import { cp, readFile, rm, writeFile } from "node:fs/promises"
import { availableParallelism, cpus, release, totalmem, type } from "node:os"
import path from "node:path"
import { parseArgs } from "node:util"
import type { z } from "zod"
import { fileExists } from "../src/adapters/files.ts"
import { localFiles } from "../src/adapters/localFiles.ts"
import { localFolder } from "../src/adapters/localFolder.ts"
import { localRunner } from "../src/adapters/localRunner.ts"
import { pnpm } from "../src/adapters/pnpm.ts"
import { vite } from "../src/adapters/vite.ts"
import { createRunBinary } from "../src/cli/processes.ts"
import type { RecordStore } from "../src/contracts/recordStore.ts"
import type { RunRecord } from "../src/contracts/runRecord.ts"
import { applyDecisions } from "../src/engine/decisions.ts"
import { summarizeRun } from "../src/engine/gate.ts"
import { runStorybook } from "../src/engine/run.ts"
import { generateStorybook } from "./generate.ts"

const CASES = {
  off: "no accessibility checks",
  fresh: "every story checked",
  reused: "every check reused",
  changed: "every image changed"
}

type Case = keyof typeof CASES

const STORY_COUNT = 320
const DATA_DIR = path.join(import.meta.dirname, ".generated")

const { values } = parseArgs({
  options: {
    cases: { type: "string", default: "off" },
    rounds: { type: "string", default: "2" },
    stories: { type: "string", default: String(STORY_COUNT) },
    workers: { type: "string", default: "8,16,24" }
  }
})

const storyCount = Number(values.stories)
const workerCounts = values.workers.split(",").map(Number)
const cases = values.cases.split(",")

if (!cases.every((candidate): candidate is Case => Object.hasOwn(CASES, candidate))) {
  throw new Error("Unknown benchmark case")
}

const records = localFiles({
  baselines: path.join(DATA_DIR, `baselines-${storyCount}`),
  runs: path.join(DATA_DIR, "runs")
})

const buildDir = await prepareStorybook(storyCount)

await approveFirstRun()

const measurements = []

// Rounds take turns through every setting, so a busy spell on this machine doesn't fall on only one of them.
for (let round = 0; round < Number(values.rounds); round += 1) {
  for (const workers of workerCounts) {
    for (const name of cases) {
      measurements.push(await measure(name, workers))
    }
  }
}

print(`${cpus()[0]?.model.trim()}, ${availableParallelism()} threads, ${Math.round(totalmem() / 2 ** 30)} GB memory`)

print(`${type()} ${release()}, Node ${process.versions.node}, ${storyCount} stories\n`)

print("| Case | Workers | Stories per second | Each round | Other load before | Matched on the first try |")

print("|---|---|---|---|---|---|")

for (const name of cases) {
  for (const workers of workerCounts) {
    const rounds = measurements.filter((entry) => entry.name === name && entry.workers === workers)
    const speeds = rounds.map(({ speed }) => speed)
    const matched = sum(rounds.map((entry) => entry.matched))
    const load = rounds.map((entry) => `${entry.load}%`)
    print(
      `| ${[
        CASES[name],
        workers,
        median(speeds).toFixed(1),
        speeds.map((speed) => speed.toFixed(1)).join(", "),
        load.join(", "),
        `${matched} of ${rounds.length * storyCount}`
      ].join(" | ")} |`
    )
  }
}

const fresh = measurements.find(({ name }) => name === "fresh")
const reused = measurements.filter(({ name }) => name === "reused")

if (fresh && reused.length > 0) {
  const isSame = reused.every(({ violations }) => violations === fresh.violations)
  print(`\nReused accessibility results ${isSame ? "match" : "DO NOT match"} fresh ones.`)
}

async function measure(name: Case, workers: number) {
  const cacheDir = path.join(DATA_DIR, "cache", String(storyCount))

  if (name === "fresh") {
    await rm(cacheDir, { recursive: true, force: true })
  }

  const load = await readLoad()
  let startedAt = 0

  const run = await capture({
    workers,
    accessibilityCacheDir: name === "fresh" || name === "reused" ? cacheDir : null,
    records: name === "changed" ? withWrongImages(records) : records,
    onStart: () => {
      startedAt = performance.now()
    }
  })

  const seconds = (performance.now() - startedAt) / 1000
  const { unchanged, unstable } = summarizeRun(run)

  const violations = JSON.stringify(
    run.results.map(({ key, outcome }) => [
      key,
      outcome.status === "captured" && outcome.accessibility.status === "checked"
        ? outcome.accessibility.violations
        : outcome.status
    ])
  )

  return { name, workers, load, speed: storyCount / seconds, matched: unchanged - unstable, violations }
}

function capture(options: {
  workers: number
  accessibilityCacheDir: string | null
  records: RecordStore
  onStart?(): void
}): Promise<RunRecord> {
  return runStorybook({
    project: "benchmark",
    branch: "main",
    commit: "none",
    title: null,
    author: null,
    projectDir: path.join(DATA_DIR, "project"),
    buildDir,
    modes: { default: { viewport: { width: 1280, height: 800 } } },
    timeoutMs: 30_000,
    stabilizers: {},
    accessibility: options.accessibilityCacheDir !== null,
    runner: localRunner(),
    blobs: localFolder(path.join(DATA_DIR, "images")),
    ...options
  })
}

/** Builds the full Storybook once. Smaller ones are copies that list fewer stories. */
async function prepareStorybook(count: number): Promise<string> {
  const full = path.join(DATA_DIR, "storybook")

  if (!(await fileExists(path.join(full, "index.json")))) {
    const projectDir = path.join(DATA_DIR, "project")
    await generateStorybook(projectDir, STORY_COUNT)
    // The generated project has no packages of its own, so Storybook runs from this package's folder.
    const run = createRunBinary(pnpm(), path.join(import.meta.dirname, ".."))
    const configDir = path.join(projectDir, ".storybook")
    await vite().build({
      projectDir,
      outputDir: full,
      run: (binary, args) => run(binary, [...args, "--config-dir", configDir])
    })
  }

  if (count === STORY_COUNT) {
    return full
  }

  const smaller = path.join(DATA_DIR, `storybook-${count}`)
  await cp(full, smaller, { recursive: true })

  const index: { entries: Record<string, z.util.JSONType> } = JSON.parse(
    await readFile(path.join(full, "index.json"), "utf8")
  )

  const step = Math.floor(STORY_COUNT / count)

  const entries = Object.entries(index.entries)
    .filter((_entry, position) => position % step === 0)
    .slice(0, count)

  await writeFile(path.join(smaller, "index.json"), JSON.stringify({ ...index, entries: Object.fromEntries(entries) }))

  return smaller
}

/** Approves every story once. Later benchmark runs compare with these images, however long ago they were made. */
async function approveFirstRun(): Promise<void> {
  const run = await capture({ workers: 16, accessibilityCacheDir: null, records })

  const { changes } = applyDecisions(
    run,
    run.results
      .filter(({ baseline }) => baseline === null)
      .map(({ key }) => ({ key, part: "image", decision: "accepted" }))
  )

  const { project, branch, commit, environment } = run
  await records.updateBaselines({ project, branch, commit, environment }, changes)
}

/** Gives each story the approved image of another story, so that every comparison finds a difference. */
function withWrongImages(store: RecordStore): RecordStore {
  return {
    ...store,
    async loadBaselines(scope) {
      const manifest = await store.loadBaselines(scope)
      const keys = Object.keys(manifest?.entries ?? {})
      const entries = keys.map((key, position) => [key, manifest?.entries[keys[(position + 1) % keys.length]!]])

      return manifest && { ...manifest, entries: Object.fromEntries(entries) }
    }
  }
}

/** Measures how busy every processor is before a run, as a percentage. */
async function readLoad(): Promise<number> {
  const read = () => {
    const times = cpus().map(({ times: { idle, irq, nice, sys, user } }) => ({
      idle,
      all: idle + irq + nice + sys + user
    }))

    return { idle: sum(times.map(({ idle }) => idle)), all: sum(times.map(({ all }) => all)) }
  }

  const before = read()
  await new Promise((resolve) => setTimeout(resolve, 500))
  const after = read()

  return Math.round(100 * (1 - (after.idle - before.idle) / (after.all - before.all)))
}

function median(numbers: readonly number[]): number {
  const sorted = numbers.toSorted((a, b) => a - b)
  const middle = sorted.length / 2

  return (sorted[Math.floor(middle)]! + sorted[Math.ceil(middle) - 1]!) / 2
}

function sum(numbers: readonly number[]): number {
  return numbers.reduce((total, number) => total + number, 0)
}

function print(text: string): void {
  process.stdout.write(`${text}\n`)
}
