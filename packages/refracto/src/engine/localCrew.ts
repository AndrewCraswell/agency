import path from "node:path"
import type { StoryResult } from "../contracts/runRecord.ts"
import { AXE_PATH, createFileCache } from "./accessibility.ts"
import { readAxe } from "./axeFile.ts"
import { openSession } from "./browserSession.ts"
import type { CaptureCrew } from "./captureCrew.ts"
import { captureStories, type CapturedStory } from "./captureStories.ts"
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
  const [axe, { session, environment }] = await Promise.all([readAxe(), openSession(runner)])
  const countWorkers = (stories: number) => Math.min(options.workers ?? runner.defaultWorkers, stories)

  return {
    environment,
    rendererId: session.rendererId ?? null,
    countWorkers,
    async capture(certain, { onResult, rest }) {
      const stories = [...certain, ...((await rest) ?? [])]
      const captured: CapturedStory[] = []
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
        onCaptured(story) {
          captured.push(story)
          onResult?.(story.result)
        }
      }).finally(() => site.close())

      return {
        results: captured.map(({ result }): StoryResult => result),
        traces: new Map(captured.map(({ result, readTrace }) => [result.key, readTrace()])),
        requestedFiles: new Set(captured.flatMap(({ requestedFiles }) => requestedFiles))
      }
    },
    close: () => session.close()
  }
}
