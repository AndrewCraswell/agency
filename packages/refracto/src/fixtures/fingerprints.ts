import { readdir, readFile, writeFile } from "node:fs/promises"
import path from "node:path"
import type { StoryFingerprints } from "../contracts/storyFingerprints.ts"
import { fingerprintStories } from "../engine/finishedFiles/fingerprintStories.ts"

/** Three stories for a tiny Storybook. */
export const THREE_STORIES = { button: "draw('Button')", card: "draw('Card')", menu: "draw('Menu')" }

/** Fingerprints a build, and fails when nobody can be certain of it. */
export async function readFingerprints(buildDir: string | Promise<string>): Promise<StoryFingerprints> {
  const result = await fingerprintStories(await buildDir)

  if (!result.fingerprints) {
    throw new Error(result.reason)
  }

  return result.fingerprints
}

/** Says why nobody can be certain of a build, or returns null when it can be read. */
export async function readReason(buildDir: string | Promise<string>): Promise<string | null> {
  const result = await fingerprintStories(await buildDir)

  return result.fingerprints ? null : result.reason
}

/** Lists the stories that have the same fingerprint in both builds. */
export function findSame(before: StoryFingerprints, after: StoryFingerprints): string[] {
  return [...after.stories].flatMap(([id, story]) => (before.stories.get(id) === story ? [id] : []))
}

/** Changes a finished build, whose names stay the same. */
export async function editFiles(buildDir: string, files: RegExp, edit: (content: string) => string): Promise<string> {
  const names = (await readdir(buildDir, { recursive: true })).filter((name) => files.test(name))
  await Promise.all(
    names.map(async (name) => {
      const file = path.join(buildDir, name)
      await writeFile(file, edit(await readFile(file, "utf8")))
    })
  )

  return buildDir
}
