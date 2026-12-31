import path from "node:path"
import { selectedBrowsers } from "../contracts/browserModes.ts"
import { AXE_PATH, createFileCache } from "./accessibility.ts"
import { readAxe } from "./axeFile.ts"
import { openBrowsers } from "./browserSession.ts"
import type { CaptureCrew } from "./captureCrew.ts"
import { captureStories } from "./captureStories.ts"
import { prepareStabilizers } from "./pageStabilizers.ts"
import { takeInTurn } from "./queue.ts"
import type { RunOptions } from "./run.ts"
import { readSiteFile, serveSite } from "./siteServer.ts"

export type LocalCrewOptions = Pick<
  RunOptions,
  | "accessibility"
  | "accessibilityCacheDir"
  | "blobs"
  | "buildDir"
  | "modes"
  | "projectDir"
  | "runner"
  | "stabilizers"
  | "timeoutMs"
  | "workers"
>

/** Captures in the browsers that the project's runner opens for this machine. */
export async function openLocalCrew(options: LocalCrewOptions): Promise<CaptureCrew> {
  const { accessibilityCacheDir, blobs, buildDir, modes, projectDir, runner, timeoutMs } = options
  const stabilizers = prepareStabilizers(options.stabilizers)

  const [axe, { sessions, environment, rendererId }] = await Promise.all([
    readAxe(),
    openBrowsers(runner, selectedBrowsers(modes))
  ])

  const countWorkers = (stories: number) => Math.min(options.workers ?? runner.defaultWorkers, stories)

  return {
    environment,
    rendererId,
    countWorkers,
    async capture(certain, { onResult, rest, traces, findBaseline }) {
      const more = await rest
      const stories = more?.length ? [...certain, ...more] : certain
      const take = takeInTurn(stories)
      const requestedFiles = new Set<string>()
      const readFile = (file: string) => readSiteFile(buildDir, file)
      const site = await serveSite(readFile, options.accessibility ? { [AXE_PATH]: axe.source } : {})

      await captureStories({
        sessions,
        site,
        readSiteFile: readFile,
        readSource: (file) => readSiteFile(projectDir, file),
        modes,
        stabilizers,
        timeoutMs,
        accessibility: options.accessibility
          ? {
              axe,
              // A stabilizer can change what axe finds without leaving a trace that `fingerprintPage` sees.
              cache: accessibilityCacheDir
                ? createFileCache(path.join(accessibilityCacheDir, stabilizers.id.slice(0, 8)))
                : null
            }
          : null,
        blobs,
        workers: countWorkers(stories.length),
        next: async () => {
          const identity = await take()

          return identity ? { identity, known: findBaseline(identity.key) } : null
        },
        onTrace: (key, trace) => traces.set(key, trace),
        onCaptured({ result, requestedFiles: files }) {
          for (const file of files) {
            requestedFiles.add(file)
          }

          onResult(result)
        }
      }).finally(() => site.close())

      return { requestedFiles }
    },
    close: sessions.close
  }
}
