import { readFile } from "node:fs/promises"
import path from "node:path"
import { z } from "zod"
import type { FingerprintResult } from "../../contracts/storyFingerprints.ts"
import { hashBytes, hashCode } from "../../hash.ts"
import type { FinishedStorybook } from "./buildReader.ts"
import { readFinishedFiles } from "./finishedFiles.ts"
import { followPieces } from "./pieces.ts"
import { takeApart } from "./takeApart.ts"

/*
 * Every story opens in the same page, `iframe.html`. So what a story shows depends on two things: what the page leads to by
 * itself, and what the story's own file leads to. In both, names lead from one piece to the next.
 *
 * Bundlers put a hash of the content into each file name. When one file changes, so do the names in every file that loads it,
 * even if nothing else is different. That is why two builds are compared by following the names to the content.
 */

const indexSchema = z.object({
  entries: z.record(
    z.string(),
    z.looseObject({ id: z.string(), type: z.string(), importPath: z.string(), exportName: z.string().optional() })
  )
})

/**
 * Fingerprints the stories of a finished Storybook, whatever built it. Never guesses: it says what it isn't certain of. That
 * includes any trouble with reading the files, because a run can always capture every story instead.
 */
export async function fingerprintStories(buildDir: string): Promise<FingerprintResult> {
  // Without a page, there is nothing to capture either.
  const page = await readFile(path.join(buildDir, "iframe.html"), "utf8")

  try {
    return await fingerprintPage(buildDir, page)
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)

    return { fingerprints: null, reason: `reading the finished files failed (${message})` }
  }
}

async function fingerprintPage(buildDir: string, page: string): Promise<FingerprintResult> {
  const [index, ownCode] = await Promise.all([
    readFile(path.join(buildDir, "index.json"), "utf8"),
    // After a change to how this folder reads a build, no fingerprint may match one from before.
    hashCode(import.meta.dirname, { withSubfolders: true })
  ])

  const parsedIndex = indexSchema.safeParse(JSON.parse(index))

  if (!parsedIndex.success) {
    return { fingerprints: null, reason: "Refracto doesn’t recognize the list of stories in this Storybook" }
  }

  const entries = Object.values(parsedIndex.data.entries)
  const storyFiles = new Set(entries.map(({ importPath }) => importPath))
  const storybook = await takeApart(await readFinishedFiles(buildDir, page, storyFiles))

  if ("reason" in storybook) {
    return { fingerprints: null, reason: storybook.reason }
  }

  const { pieces, storyLists, modules } = storybook
  const load = (name: string) => pieces.get(name)!
  const shared = followPieces([storybook.page], load)

  if (usesListTwice(storybook, shared.numbers.keys())) {
    return { fingerprints: null, reason: "something that all stories load can show other stories" }
  }

  // The page only uses the line of the current story in these lists, but a story can use all of them.
  const known = new Map([...shared.numbers].filter(([name]) => !storyLists?.has(name)))
  const loadForStory = (name: string) => storyLists?.get(name)?.whole ?? load(name)

  const own = new Map(
    [...storybook.storyFiles].map(([file, piece]) => [file, followPieces([piece], loadForStory, known)] as const)
  )

  const reached = new Set([shared, ...own.values()].flatMap(({ numbers }) => [...numbers.keys()]))
  const unexplained = storybook.findForEveryStory([...pieces.keys()].filter((name) => !reached.has(name)))

  if ("reason" in unexplained) {
    return { fingerprints: null, reason: unexplained.reason }
  }

  // The path counts too, because a story that puts the address together itself gets something else when two of these files
  // change places. What only a story leads to counts for that story, and not here.
  const names = unexplained.everyStory.toSorted()
  const forEveryStory = new Set(names)

  const { hash } = followPieces([{ hash: JSON.stringify(names), uses: names }], (name) =>
    forEveryStory.has(name) ? loadForStory(name) : { hash: "", uses: [] }
  )

  const everyStory = hashBytes(JSON.stringify([ownCode, shared.hash, hash]))

  const covered = new Set([
    "iframe.html",
    "index.json",
    ...reached,
    ...names,
    ...(modules?.byFile.keys() ?? []),
    ...(modules?.otherStarts ?? [])
  ])

  const importPaths = new Map(entries.map(({ id, importPath }) => [id, importPath]))

  const stories = entries.filter(({ type }) => type === "story")
  const perStory = new Map<string, string>()

  if (storybook.splitStories) {
    for (const [file, group] of Map.groupBy(stories, (entry) => entry.importPath)) {
      const names = new Set(group.flatMap(({ exportName }) => (exportName ? [exportName] : [])))

      if (names.size !== group.length) {
        continue
      }

      const split = storybook.splitStories(file, names, [...known.keys(), ...own.get(file)!.numbers.keys()])

      if (!split || shared.numbers.has(split.module)) {
        continue
      }

      const { module, hashes } = split

      const { hash } = followPieces(
        [storybook.storyFiles.get(file)!],
        (name) => (name === module ? { ...loadForStory(name), hash: split.shared } : loadForStory(name)),
        known
      )

      for (const entry of group) {
        if (entry.exportName) {
          perStory.set(entry.id, hashBytes(JSON.stringify([hash, hashes.get(entry.exportName)])))
        }
      }
    }
  }

  return {
    fingerprints: {
      shared: everyStory,
      stories: new Map(
        stories.map((entry) => [
          entry.id,
          hashBytes(JSON.stringify([everyStory, perStory.get(entry.id) ?? own.get(entry.importPath)!.hash, entry]))
        ])
      ),
      // The page asks for the index, but it only uses the story's own entry.
      covers: (file) => covered.has(file),
      expects(storyId, file) {
        // Its modules can be in files that the story asks for anyway, so no other request would show them.
        if (modules?.otherStarts.includes(file)) {
          return false
        }

        const numbers = own.get(importPaths.get(storyId) ?? "")?.numbers
        const isOwn = (name: string) => shared.numbers.has(name) || numbers?.has(name) === true
        const names = modules?.byFile.get(file)

        // A story only loads a file with modules because it uses one of them.
        return isOwn(file) || (names ? names.length === 0 || names.some(isOwn) : !reached.has(file))
      }
    }
  }
}

/**
 * Whether the page does more with a list of stories than to open the current one, such as a decorator that shows another
 * story. Otherwise, one place in Storybook's own code uses each list, and no story is in two of them. A list also mentions
 * itself.
 */
function usesListTwice({ page, pieces, storyLists }: FinishedStorybook, shared: Iterable<string>): boolean {
  const usesOfOthers = [...shared].map((name) => pieces.get(name)!.uses.filter((used) => used !== name))

  const storyFiles = [page.uses, ...usesOfOthers].flat().flatMap((name) => storyLists?.get(name)?.storyFiles ?? [])

  return new Set(storyFiles).size < storyFiles.length
}
