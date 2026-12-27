import { hashBytes } from "../../../hash.ts"
import type { FinishedFiles, FinishedStorybook, StoryList } from "../buildReader.ts"
import { readNames, type Piece } from "../pieces.ts"
import { findNextCode } from "../scriptText.ts"
import { findEffects } from "./fileEffects.ts"
import { findForEveryStory, findLeftovers } from "./leftovers.ts"
import { createModuleFinder, findLoadedIds, isList, takeListLines, worksOutFileId } from "./moduleCode.ts"
import { findBundle, findDoubt, type Bundle } from "./moduleFiles.ts"
import { nameModule } from "./names.ts"
import { findStyles, hasOnlyKnownLoaders, takeFileTables, type StartScript } from "./startScript.ts"

/*
 * webpack and Rspack put many modules into one file: `push([["8y"],{"./src/Button.tsx"(e,t,n){…}}])`. Each has its path as a
 * name. Which modules share a file depends on the size of all of them, so only the modules count here, and not the files.
 *
 * One module has a list with a line for each story file: `"./Button.stories.tsx":["./src/Button.stories.tsx",["8y"]]`. The line
 * says which module it is, and the IDs of the files that the page needs for it. A file can get another ID after any edit, so what
 * the file does counts in place of its ID, wherever that is certain.
 *
 * `moduleFiles.ts`, `moduleCode.ts`, `startScript.ts`, and `names.ts` know how the two bundlers write all that. The other files
 * only decide what counts as a change.
 */

/** The last line of a file, with the name of a file that no story loads. */
const SOURCE_MAP_LINK = /(?:\/\/|\/\*)# sourceMappingURL=[^\s"'`*]*(?:\*\/)?\s*$/

interface OtherFiles {
  /** What counts of each file, by its path. */
  otherTexts: readonly (readonly [file: string, text: string])[]
  /** The scripts that start the page. */
  starts: readonly StartScript[]
  /** Scripts that start something else. */
  otherStarts: readonly string[]
}

/**
 * Takes apart a build that keeps many modules in one file. Returns the reason when it can't be certain of something, and null
 * if no file has such modules.
 */
export async function readModulesInFiles(build: FinishedFiles): Promise<FinishedStorybook | { reason: string } | null> {
  const { page, files, storyFiles } = build
  const texts = new Map([...build.texts].map(([file, text]) => [file, text.replace(SOURCE_MAP_LINK, "")]))
  const found = findBundle(texts, storyFiles)

  if (!found) {
    return null
  }

  const [listName, bundle] = found
  const { codeById, modulesByFile } = bundle
  const doubt = findDoubt(bundle, storyFiles)

  if (doubt !== null) {
    return { reason: doubt }
  }

  const read = readNames(files)
  const pageFiles = new Set(read(page).files)
  const { otherTexts, starts, otherStarts } = readOtherFiles(texts, listName, bundle, pageFiles)
  const findModuleNames = createModuleFinder(codeById)

  const stylesById = findStyles(
    files,
    starts.flatMap(({ styleTables }) => styleTables)
  )

  const findStylesOf = (ids: readonly string[]) => ids.flatMap((id) => stylesById.get(id) ?? [])

  // The styles of a file count by themselves, but only when it's known which ones those are. If not, only the ID shows a change.
  const placedFiles = new Set([...pageFiles, ...[...stylesById.values()].flat()])
  const loadsStyles = starts.length === 0 || starts.some(({ text }) => text.includes("stylesheet"))
  const knowsStyles = !loadsStyles || files.every((file) => !file.endsWith(".css") || placedFiles.has(file))
  const knowsLoading = knowsStyles && starts.length > 0 && starts.every(({ text }) => hasOnlyKnownLoaders(text))
  const effects = knowsLoading ? findEffects(bundle, starts) : new Map<string, string>()

  const readPiece = (text: string, styles: readonly string[] = []): Piece => {
    const { content, files: names } = read(text)

    return { hash: hashBytes(content), uses: [...styles, ...names, ...findModuleNames(text)] }
  }

  const describeFile = (id: string) => effects.get(id) ?? id
  const storyLists = new Map<string, StoryList>()
  const linesByStoryFile = new Map<string, Piece[]>([...storyFiles].map((file) => [file, []]))

  const modules = [...codeById].map(([id, codes]) => {
    const versions = [...codes].map((code) => {
      const list = isList(id) ? takeListLines(code, storyFiles, describeFile) : null

      for (const line of list?.lines ?? []) {
        linesByStoryFile.get(line.storyFile)?.push(readPiece(line.text, findStylesOf(line.ids)))
      }

      if (list && list.lines.length > 0) {
        storyLists.set(nameModule(id), {
          // Each file is there with and without its ending.
          storyFiles: [...new Set(list.lines.map(({ storyFile }) => storyFile))],
          whole: readPiece(list.whole, findStylesOf([...list.ids, ...list.lines.flatMap(({ ids }) => ids)]))
        })
      }

      return readPiece(list?.text ?? code, findStylesOf([...(list?.ids ?? []), ...findLoadedIds(code)]))
    })

    const hashes = new Set(versions.map(({ hash }) => hash))

    return [
      nameModule(id),
      { hash: [...hashes].toSorted().join(), uses: versions.flatMap(({ uses }) => uses) }
    ] as const
  })

  const pieces = new Map<string, Piece>([
    ...modules,
    ...otherTexts.map(([file, text]) => [file, readPiece(text)] as const),
    // Other files can name one of these, which alone says nothing about the modules in it.
    ...[...modulesByFile.keys()].map((file) => [file, { hash: "", uses: [] }] as const)
  ])

  const pagePiece = readPiece(page)

  const usedNames = new Set(
    [pagePiece, ...pieces.values(), ...[...linesByStoryFile.values()].flat()].flatMap(({ uses }) => uses)
  )

  const leftovers = findLeftovers(bundle, usedNames, [
    page,
    ...bundle.toRun.values(),
    ...starts.map(({ text }) => text),
    ...otherStarts.map((file) => texts.get(file)!)
  ])

  if (leftovers.size > 0) {
    // Such a module could load any of these files. Then what is in them counts for the stories that use it.
    for (const [id, codes] of codeById) {
      if (!isList(id) && [...codes].some(worksOutFileId)) {
        const { hash, uses } = pieces.get(nameModule(id))!
        pieces.set(nameModule(id), { hash, uses: [...uses, ...leftovers] })
      }
    }
  }

  const otherFiles = await build.hashFiles([...usedNames].filter((name) => !pieces.has(name)))
  const textsWithoutModules = [page, ...otherTexts.map(([, text]) => text)]
  const leadsTo = (name: string) => (storyLists.get(name)?.whole ?? pieces.get(name))?.uses ?? []

  return {
    page: pagePiece,
    storyFiles: new Map(
      [...linesByStoryFile].map(([file, lines]) => [
        file,
        { hash: lines.map(({ hash }) => hash).join(), uses: [nameModule(file), ...lines.flatMap(({ uses }) => uses)] }
      ])
    ),
    pieces: new Map([...pieces, ...[...otherFiles].map(([file, hash]) => [file, { hash, uses: [] }] as const)]),
    findForEveryStory: (names) => findForEveryStory(bundle, names, leftovers, textsWithoutModules, leadsTo),
    storyLists,
    modules: { byFile: modulesByFile, otherStarts }
  }
}

/** Reads the scripts and styles that aren't only modules. */
function readOtherFiles(
  texts: ReadonlyMap<string, string>,
  listName: string,
  { modulesByFile, toRun }: Bundle,
  pageFiles: ReadonlySet<string>
): OtherFiles {
  const otherStarts: string[] = []
  const starts: StartScript[] = []

  const otherTexts = [...texts].flatMap(([file, text]): [string, string][] => {
    if (modulesByFile.has(file)) {
      return []
    }

    // Only the script that starts the page knows the list as well, or one that starts something else, such as a web worker.
    if (file.endsWith(".css") || toRun.has(file) || !text.includes(listName.slice(listName.lastIndexOf(".") + 1))) {
      return [[file, toRun.get(file) ?? text]]
    }

    if (!pageFiles.has(file)) {
      otherStarts.push(file)

      return [[file, text]]
    }

    const start = takeFileTables(text.slice(findNextCode(text, 0)))
    starts.push(start)

    return [[file, start.text]]
  })

  return { otherTexts, starts, otherStarts }
}
