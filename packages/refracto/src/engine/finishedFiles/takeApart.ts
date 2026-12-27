import type { BuildReader, FinishedFiles, FinishedStorybook } from "./buildReader.ts"
import { readFileForEachStory } from "./fileForEachStory.ts"
import { readModulesInFiles } from "./modulesInFiles/readModulesInFiles.ts"

/** One for each way to keep the code of a Storybook in files. No two of them can read the same build. */
export const BUILD_READERS: readonly BuildReader[] = [readModulesInFiles, readFileForEachStory]

/** Finds the reader that knows the format of a build, and takes the build apart with it. */
export async function takeApart(build: FinishedFiles): Promise<FinishedStorybook | { reason: string }> {
  let reason: string | undefined

  for (const read of BUILD_READERS) {
    const storybook = await read(build)

    if (storybook && !("reason" in storybook)) {
      return storybook
    }

    // The next one can still know the build. A script that was only copied into it can be in another format.
    reason ??= storybook?.reason
  }

  return { reason: reason ?? "Refracto doesn’t recognize the finished files of this Storybook" }
}
