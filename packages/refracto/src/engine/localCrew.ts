import path from "node:path"
import { AXE_PATH, createFileCache } from "./accessibility.ts"
import { readAxe } from "./axeFile.ts"
import { openSession } from "./browserSession.ts"
import type { CaptureCrew } from "./captureCrew.ts"
import { captureStories } from "./captureStories.ts"
import { prepareStabilizers } from "./pageStabilizers.ts"
import { takeInTurn } from "./queue.ts"
import type { RunOptions } from "./run.ts"
import { readSiteFile, serveSite } from "./siteServer.ts"
import type { StoryTrace } from "./storyTrace.ts"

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
  const [axe, { session, environment }] = await Promise.all([readAxe(), openSession(runner)])
  const countWorkers = (stories: number) => Math.min(options.workers ?? runner.defaultWorkers, stories)

  return {
    environment,
    rendererId: session.rendererId ?? null,
    countWorkers,
    async capture(certain, { onResult, rest }) {
      const stories = [...certain, ...((await rest) ?? [])]
      const traces = new Map<string, () => StoryTrace>()
      const requestedFiles = new Set<string>()
      const readFile = (file: string) => readSiteFile(buildDir, file)
      const site = await serveSite(readFile, options.accessibility ? { [AXE_PATH]: axe.source } : {})

      await captureStories({
        session,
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
        next: takeInTurn(stories),
        onCaptured({ result, readTrace, requestedFiles: files }) {
          traces.set(result.key, readTrace)

          for (const file of files) {
            requestedFiles.add(file)
          }

          onResult?.(result)
        }
      }).finally(() => site.close())

      const captured = new Map<string, StoryTrace>()

      for (const [key, read] of traces) {
        captured.set(key, read())
      }

      return { traces: captured, requestedFiles }
    },
    close: () => session.close()
  }
}
