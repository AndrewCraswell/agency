import { readFile, rm } from "node:fs/promises"
import path from "node:path"
import { isMissing, writeFileSafely } from "../adapters/files.ts"
import { readSiteFile, serveSite, type SiteServer } from "../engine/siteServer.ts"
import type { RunStorybook } from "../review/model.ts"

/** It is inside the build, so that a new build takes it away together with the old files. */
const RUN_FILE = "refracto-run.txt"

interface SavedStorybook {
  url: string
  /** The run it was built for. */
  runId: string
}

/** Remembers which run a finished Storybook belongs to. */
export async function saveStorybookRun(directory: string, runId: string): Promise<void> {
  await writeFileSafely(path.join(directory, RUN_FILE), runId)
}

/** Comes before a new build, because one that fails or stops halfway belongs to no run. */
export async function forgetStorybook(directory: string): Promise<void> {
  await rm(path.join(directory, RUN_FILE), { force: true })
}

/** Serves the Storybook of the last run that built one. A new run can replace it while the review app is open. */
export function serveSavedStorybook(directory: string) {
  let served: { runId: string; site: SiteServer } | null = null
  let latest: Promise<SavedStorybook | null> = Promise.resolve(null)

  async function update(): Promise<SavedStorybook | null> {
    const runId = await readStorybookRun(directory)

    if (served && served.runId !== runId) {
      await served.site.close()
      served = null
    }

    if (runId && !served) {
      // It opens in the user's own browser, which would show files of the last run again at the same address.
      served = { runId, site: await serveSite((file) => readSiteFile(directory, file), {}, { port: 0 }) }
    }

    return served && { runId: served.runId, url: served.site.url }
  }

  return {
    async find(runId: string): Promise<RunStorybook> {
      // One at a time, so that two pages that ask at once don't both start a server.
      latest = latest.catch(() => null).then(update)
      const saved = await latest

      if (!saved) {
        return { state: "missing" }
      }

      return saved.runId === runId ? { state: "ready", url: saved.url } : { state: "replaced" }
    }
  }
}

/** Finds out which run the saved Storybook belongs to, without serving it. */
export async function readStorybookRun(directory: string): Promise<string | null> {
  try {
    return await readFile(path.join(directory, RUN_FILE), "utf8")
  } catch (error) {
    if (isMissing(error)) {
      return null
    }

    throw error
  }
}
