import type { StoryResult } from "@better-apps/refracto/contracts/runRecord"
import { plural } from "@better-apps/refracto/plural"
import { findLooks } from "@better-apps/refracto/review/local/findPictures"
import { limitAsync, uniq } from "es-toolkit"
import { findByName, loadLatestRun } from "./decide.ts"
import { pictureFolder } from "./exportPicture.ts"
import { loadProjectConfig } from "./openProject.ts"
import { describeDashboardRun, isOtherRun, readOtherRun, type OtherRun, type OtherRunFlags } from "./otherRun.ts"
import { findTextStream, print, printJson } from "./output.ts"
import { drawPictureList } from "./screens/drawPictureList.ts"
import type { KeyStore } from "./signIn/keyStore.ts"
import { describeForScripts } from "./status.ts"
import { readTerminal } from "./terminal/readTerminal.ts"
import { describeOrigin, firstLine } from "./viewRun.ts"

/** A run can have thousands of pictures, and the dashboard sends each one on its own. */
const STORIES_AT_ONCE = 8

export interface PicturesFlags extends OtherRunFlags {
  json?: boolean
  /** Also the pictures of stories that look the same as before. */
  all?: boolean
}

/** Saves pictures of a run as files that people can open. Without names, those of every story that changed. */
export async function savePictures(names: readonly string[], flags: PicturesFlags, keys?: KeyStore): Promise<void> {
  if (isOtherRun(flags)) {
    return readOtherRun(flags, (other) => saveFrom(other, names, flags), keys)
  }

  const config = await loadProjectConfig()
  const run = await loadLatestRun(config)
  const places = { blobs: config.blobs, folder: pictureFolder(run.id) }

  return saveFrom({ run, places, options: "", decideOptions: "", newestOptions: null, dashboard: null }, names, flags)
}

async function saveFrom(
  { run, places, options, dashboard }: OtherRun,
  names: readonly string[],
  { json = false, all = false }: PicturesFlags
): Promise<void> {
  const named = findByName(run.results, names, { run: "This run", options })
  const chosen = names.length > 0 ? named : run.results.filter((result) => all || isDifferent(result))

  const save = limitAsync(async (result: StoryResult) => {
    const { id, mode, before, after, difference } = await describeForScripts(run, result, places)

    return { id, mode, before, after, difference }
  }, STORIES_AT_ONCE)

  const saved = await Promise.all(chosen.map(save))

  if (json) {
    const { id, branch, commit, startedAt } = run

    printJson({
      run: { id, branch, commit, startedAt, ...describeDashboardRun(run, dashboard) },
      folder: places.folder,
      pictures: saved
    })

    return
  }

  const pictures = saved.map(({ id, mode, before, after, difference }) => ({
    story: firstLine(id),
    mode: firstLine(mode),
    kinds: [
      ...(before === null ? [] : ["before" as const]),
      ...(after === null ? [] : ["after" as const]),
      ...(difference === null ? [] : ["difference" as const])
    ]
  }))

  const count = pictures.reduce((sum, { kinds }) => sum + kinds.length, 0)
  const [first] = uniq(pictures.map(({ story }) => story))

  const view = {
    origin: describeOrigin(run, new Date()),
    pictures,
    summary: count === 0 ? "" : `${plural(count, "picture")} in ${places.folder}`,
    next:
      first === undefined
        ? [{ command: `refracto pictures${options} --all`, reason: "Get those of every story" }]
        : [{ command: `refracto show ${first}${options}`, reason: "See one story" }]
  }

  print(drawPictureList(view, await readTerminal(findTextStream())))
}

/** An unchanged story has the same picture before and after. */
function isDifferent(result: StoryResult): boolean {
  const { before, after } = findLooks(result)

  return before?.image !== after?.image
}
