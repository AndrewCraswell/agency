import { cp, mkdir, mkdtemp, readFile, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"
import { afterAll, beforeAll, expect, it, vi } from "vite-plus/test"
import { initTestRepository } from "../src/fixtures/gitRepository.ts"
import { runCommand } from "../src/project/processes.ts"
import { PUBLIC_FILES, publishAction } from "./publishAction.ts"

// Every step starts git, which takes seconds in total on a busy machine. So the tests share the first version, and run at
// the same time.
vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 })

let directory: string
let published: string
let isNew: boolean

beforeAll(async () => {
  directory = await mkdtemp(path.join(tmpdir(), "refracto-"))
  published = path.join(directory, "published")
  await mkdir(published)
  initTestRepository(published, { bare: true })
  isNew = await publishAction({ remote: published, version: "1.2.3" })
})

afterAll(() => rm(directory, { recursive: true, force: true, maxRetries: 5 }))

async function git(repository: string, ...args: string[]): Promise<string> {
  const { output } = await runCommand("git", args, repository)

  return output.trim()
}

it("fills an empty repository, and tags the version", async () => {
  expect(isNew).toBe(true)

  const files = await git(published, "ls-tree", "-r", "--name-only", "main")
  expect(files.split("\n").toSorted()).toEqual(Object.keys(PUBLIC_FILES).toSorted())
  expect(await git(published, "rev-parse", "v1.2.3", "v1")).toBe(await git(published, "rev-parse", "main", "main"))
})

it.concurrent("moves the tag of the major version, and leaves the exact one alone", async () => {
  const remote = path.join(directory, "newer")
  await cp(published, remote, { recursive: true })
  const first = await git(remote, "rev-parse", "v1.2.3")
  await publishAction({ remote, version: "1.3.0" })

  expect(await git(remote, "rev-parse", "v1.2.3")).toBe(first)
  expect(await git(remote, "rev-parse", "v1")).toBe(await git(remote, "rev-parse", "v1.3.0"))
  expect(await git(remote, "rev-parse", "v1")).not.toBe(first)
})

it.concurrent("changes nothing when the version is already there, or in a trial", async () => {
  const before = await git(published, "show-ref")

  const outcomes = await Promise.all([
    publishAction({ remote: published, version: "1.2.3" }),
    publishAction({ remote: published, version: "2.0.0", isTrial: true })
  ])

  expect(outcomes).toEqual([false, true])
  expect(await git(published, "show-ref")).toBe(before)
})

it.each(Object.entries(PUBLIC_FILES).filter(([file]) => file.endsWith(".yml")))(
  "publishes %s without anything that only this repository has",
  async (_file, source) => {
    const content = await readFile(path.join(import.meta.dirname, "../../..", source), "utf8")
    const used = [...content.matchAll(/^\s*(?:- )?uses: (.+)$/gm)].map(([, action]) => action!)

    expect(used).not.toHaveLength(0)
    expect(used.filter((action) => !/^actions\/[\w-]+(\/[\w-]+)?@v\d+$/.test(action))).toEqual([])
  }
)
