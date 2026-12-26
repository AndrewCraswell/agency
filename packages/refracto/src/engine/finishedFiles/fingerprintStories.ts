import { readdir, readFile } from "node:fs/promises"
import path from "node:path"
import { z } from "zod"
import type { FingerprintResult } from "../../contracts/storyFingerprints.ts"
import { hashBytes, hashCode } from "../../hash.ts"
import { readFileForEachStory } from "./fileForEachStory.ts"
import { readModulesInFiles } from "./modulesInFiles.ts"
import { followPieces, TEXT_FILE, type FinishedStorybook } from "./pieces.ts"

/*
 * Every story opens in the same page, `iframe.html`. So what a story shows depends on two things: what the page leads to by
 * itself, and what the story's own file leads to. In both, names lead from one piece to the next.
 *
 * Bundlers put a hash of the content into each file name. When one file changes, so do the names in every file that loads it,
 * even if nothing else is different. That is why two builds are compared by following the names to the content.
 */

/** The parts of Storybook around the page, which no story sees. */
const OUTSIDE_THE_PAGE = /^(?:sb-manager|sb-addons)\/|^(?:index\.html|index\.json|iframe\.html)$|\.map$/

const indexSchema = z.object({
  entries: z.record(z.string(), z.looseObject({ id: z.string(), type: z.string(), importPath: z.string() }))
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
  const [index, ownCode, files] = await Promise.all([
    readFile(path.join(buildDir, "index.json"), "utf8"),
    // After a change to how this folder reads a build, no fingerprint may match one from before.
    hashCode(import.meta.dirname),
    listFiles(buildDir)
  ])

  const parsedIndex = indexSchema.safeParse(JSON.parse(index))

  if (!parsedIndex.success) {
    return { fingerprints: null, reason: "Refracto doesn’t recognize the list of stories in this Storybook" }
  }

  const entries = Object.values(parsedIndex.data.entries)
  const storyFiles = new Set(entries.map(({ importPath }) => importPath))
  const storybook = await takeApart(buildDir, page, files, storyFiles)

  if ("reason" in storybook) {
    return { fingerprints: null, reason: storybook.reason }
  }

  const { pieces, storyLists, modulesByFile, otherStarts } = storybook
  const load = (name: string) => pieces.get(name)!
  const shared = followPieces([storybook.page], load)

  if (usesListTwice(storybook, shared.numbers.keys())) {
    return { fingerprints: null, reason: "something that all stories load can show other stories" }
  }

  // The page only uses the line of the current story in these lists, but a story can use all of them.
  const known = new Map([...shared.numbers].filter(([name]) => !storyLists.has(name)))
  const loadForStory = (name: string) => storyLists.get(name)?.whole ?? load(name)

  const own = new Map(
    [...storybook.storyFiles].map(([file, piece]) => [file, followPieces([piece], loadForStory, known)] as const)
  )

  const reached = new Set([shared, ...own.values()].flatMap(({ numbers }) => [...numbers.keys()]))
  const judgement = storybook.judgeUnused([...pieces.keys()].filter((name) => !reached.has(name)))

  if ("reason" in judgement) {
    return { fingerprints: null, reason: judgement.reason }
  }

  // The path counts too, because a story that puts the address together itself gets something else when two of these files
  // change places.
  const unexplained = judgement.everyStory.toSorted().map((file) => [file, load(file).hash])
  const everyStory = hashBytes(JSON.stringify([ownCode, shared.hash, unexplained]))

  const covered = new Set([
    "iframe.html",
    "index.json",
    ...reached,
    ...judgement.everyStory,
    ...modulesByFile.keys(),
    ...otherStarts
  ])

  const importPaths = new Map(entries.map(({ id, importPath }) => [id, importPath]))

  return {
    fingerprints: {
      shared: everyStory,
      stories: new Map(
        entries
          .filter(({ type }) => type === "story")
          .map((entry) => [entry.id, hashBytes(JSON.stringify([everyStory, own.get(entry.importPath)!.hash, entry]))])
      ),
      // The page asks for the index, but it only uses the story's own entry.
      covers: (file) => covered.has(file),
      expects(storyId, file) {
        // Its modules can be in files that the story asks for anyway, so no other request would show them.
        if (otherStarts.includes(file)) {
          return false
        }

        const numbers = own.get(importPaths.get(storyId) ?? "")?.numbers
        const isOwn = (name: string) => shared.numbers.has(name) || numbers?.has(name) === true
        const modules = modulesByFile.get(file)

        // A story only loads a file with modules because it uses one of them.
        return isOwn(file) || (modules ? modules.length === 0 || modules.some(isOwn) : !reached.has(file))
      }
    }
  }
}

/**
 * Whether the page does more with a list of stories than to open the current one, such as a decorator that shows another
 * story. Otherwise, one module of Storybook uses each list, and no story is in two of them. A list also mentions itself.
 */
function usesListTwice({ page, pieces, storyLists }: FinishedStorybook, shared: Iterable<string>): boolean {
  const usesOfOthers = [...shared].map((name) => pieces.get(name)!.uses.filter((used) => used !== name))

  const lists = [page.uses, ...usesOfOthers].flatMap((uses) =>
    [...new Set(uses)].filter((name) => storyLists.has(name))
  )

  const storyFiles = lists.flatMap((name) => storyLists.get(name)!.storyFiles)

  return new Set(storyFiles).size < storyFiles.length
}

/** Recognizes how the build keeps its code, and takes it apart that way. */
async function takeApart(
  buildDir: string,
  page: string,
  files: readonly string[],
  storyFiles: ReadonlySet<string>
): Promise<FinishedStorybook | { reason: string }> {
  const texts = new Map(
    [
      ...(await readFiles(
        buildDir,
        files.filter((file) => TEXT_FILE.test(file))
      ))
    ].map(([file, bytes]) => [file, new TextDecoder().decode(bytes)])
  )

  const options = {
    page,
    files,
    texts,
    storyFiles,
    hashFiles: (names: readonly string[]) => hashFiles(buildDir, names)
  }

  const modules = await readModulesInFiles(options)

  if (modules && !("reason" in modules)) {
    return modules
  }

  // A script that was only copied into the Storybook can have modules, too.
  return (
    (await readFileForEachStory(options)) ??
    modules ?? { reason: "Refracto doesn’t recognize the finished files of this Storybook" }
  )
}

/** Lists what can be part of a story, with paths as in an address. */
async function listFiles(buildDir: string): Promise<string[]> {
  const entries = await readdir(buildDir, { recursive: true, withFileTypes: true })

  return entries
    .filter((entry) => entry.isFile())
    .map((entry) => path.relative(buildDir, path.join(entry.parentPath, entry.name)).split(path.sep).join("/"))
    .filter((file) => !OUTSIDE_THE_PAGE.test(file))
}

async function readFiles(buildDir: string, files: readonly string[]): Promise<Map<string, Uint8Array>> {
  return new Map(
    await Promise.all(files.map(async (file) => [file, await readFile(path.join(buildDir, file))] as const))
  )
}

async function hashFiles(buildDir: string, files: readonly string[]): Promise<Map<string, string>> {
  const contents = await readFiles(buildDir, files)

  return new Map([...contents].map(([file, bytes]) => [file, hashBytes(bytes)]))
}
