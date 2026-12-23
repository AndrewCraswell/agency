import type { CaptureModes } from "../contracts/captureMode.ts"
import type { StoryIdentity } from "../contracts/runRecord.ts"
import type { Story } from "./storybookBuild.ts"

/** Lists every capture in a stable order, with nothing specific to this machine. */
export function planCaptures(stories: readonly Story[], modes: CaptureModes): StoryIdentity[] {
  return Object.keys(modes)
    .flatMap((mode) =>
      stories.map((story) => ({
        key: `${story.id}/${mode}`,
        storyId: story.id,
        title: story.title,
        name: story.name,
        mode,
        file: story.file,
        hasTest: story.hasTest
      }))
    )
    .toSorted((a, b) => compareText(a.key, b.key))
}

export function parseKey(key: string): { storyId: string; mode: string } {
  const [storyId = "", mode = ""] = key.split("/", 2)

  return { storyId, mode }
}

/** Orders text the same way on every machine, whatever its language settings. */
export function compareText(a: string, b: string): number {
  if (a === b) {
    return 0
  }

  return a < b ? -1 : 1
}
