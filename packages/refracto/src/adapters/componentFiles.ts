import { once } from "es-toolkit"
import type { BaselineChange, BaselineManifest, CaptureEnvironment } from "../contracts/baselines.ts"
import { browserForMode } from "../contracts/browserModes.ts"
import { parseKey } from "../contracts/captureMode.ts"
import { hashBytes } from "../hash.ts"
import { findComponentId } from "../review/findComponentId.ts"
import { changeManifest, formatManifest, parseManifest } from "./manifests.ts"

/** Windows only opens paths of up to 260 characters, and the folders above the file need most of them. */
const MOST_CHARACTERS = 64
const SHORT_NAME = 40
const SHORT_HASH = 10

/** Windows doesn't allow these names, whatever comes after the first dot. */
const RESERVED = /^(?:aux|con|nul|prn|com\d|lpt\d)$/

/** A component can really be called that. Without a hash of its own, it could share the file of another component. */
const HASHED = new RegExp(`-[0-9a-f]{${SHORT_HASH}}$`)

/** Adding a browser must not invalidate a different browser's approvals. */
export async function readBrowserBaselines(
  environment: CaptureEnvironment,
  read: (id: string) => Promise<BaselineManifest | null>
): Promise<BaselineManifest | null> {
  if (!environment.browsers) {
    return read(environment.id)
  }

  const manifests = await Promise.all(environment.browsers.map(({ id }) => read(id)))
  const combined = joinManifests(manifests.filter((item) => item !== null))

  return combined && { ...combined, environment }
}

/** Keep one atomic update across the browser folders, even for a streamed review. */
export function changeBrowserFiles(environment: CaptureEnvironment, inFolder: (id: string) => ComponentFiles) {
  const writers = new Map(
    (environment.browsers ?? [environment]).map(
      (item) => [item.browser, { id: item.id, change: changeComponentFiles(item, inFolder(item.id)) }] as const
    )
  )

  return async (changes: readonly BaselineChange[]) => {
    const groups = Map.groupBy(changes, ({ key }) => browserForMode(parseKey(key).mode))

    const files = await Promise.all(
      [...groups].map(async ([browser, group]) => {
        const writer = writers.get(browser)

        if (!writer) {
          throw new Error(`This run has no baselines for ${browser}.`)
        }

        return (await writer.change(group)).map((file) => ({ ...file, name: `${writer.id}/${file.name}` }))
      })
    )

    return files.flat()
  }
}

/** Reads the files of one environment. */
export interface ComponentFiles {
  list(this: void): Promise<readonly string[]>
  /** Returns the content of files in the order of their names, with null for one that doesn't exist. */
  read(this: void, names: readonly string[]): Promise<readonly (string | null)[]>
}

/** A file of baselines, as it was and as it has to be. `null` means that there is no file. */
export interface ChangedFile {
  name: string
  before: string | null
  after: string | null
}

/**
 * Names the file that has a component's baselines in every mode, such as `forms-button.json`. Names that a system could
 * refuse or confuse with another one, such as those with capital letters, end in a hash.
 */
export function nameComponentFile(key: string): string {
  // A key starts with the story's ID.
  const component = findComponentId(parseKey(key).storyId)

  if (
    /^[a-z0-9_-]+$/.test(component) &&
    component.length <= MOST_CHARACTERS &&
    !RESERVED.test(component) &&
    !HASHED.test(component)
  ) {
    return `${component}.json`
  }

  const readable = component
    .normalize("NFC")
    .toLowerCase()
    .replaceAll(/[^\p{L}\p{N}_-]+/gu, "-")

  return `${Array.from(readable).slice(0, SHORT_NAME).join("")}-${hashBytes(component).slice(0, SHORT_HASH)}.json`
}

export const nameComponentFiles = (keys: readonly string[]): string[] => [...new Set(keys.map(nameComponentFile))]

/**
 * Applies every change to the files of its component, or none. A file that has nothing left has to go. Leaves out files
 * that stay as they are, because GitHub refuses to delete one that doesn't exist. One update can take several calls, each
 * with other components.
 */
export function changeComponentFiles(
  environment: CaptureEnvironment,
  files: ComponentFiles
): (changes: readonly BaselineChange[]) => Promise<ChangedFile[]> {
  const readCreatedAt = once(async () => (await readFirst(files))?.createdAt ?? new Date().toISOString())

  return async (changes) => {
    const byName = Map.groupBy(changes, ({ key }) => nameComponentFile(key))
    const names = [...byName.keys()]
    const texts = await files.read(names)
    const manifests = names.map((name, index) => parseOptional(texts[index], name))
    const known = manifests.find((manifest) => manifest !== null)
    const createdAt = known?.createdAt ?? (await readCreatedAt())

    return names.flatMap((name, index) => {
      const before = texts[index] ?? null
      const current = manifests[index] ?? { environment, createdAt, entries: {} }
      const manifest = changeManifest(current, environment, byName.get(name)!)
      const after = Object.keys(manifest.entries).length > 0 ? formatManifest(manifest) : null

      return before === after ? [] : [{ name, before, after }]
    })
  }
}

/** Splits changes into groups that each have whole components, so that one component's file is only written once. */
export async function* groupByFile(
  changes: Iterable<BaselineChange> | AsyncIterable<BaselineChange>,
  most: number
): AsyncIterable<readonly BaselineChange[]> {
  const finished = new Set<string>()
  let group: BaselineChange[] = []
  let current: string | null = null

  for await (const change of changes) {
    const name = nameComponentFile(change.key)

    if (name !== current) {
      if (current !== null) {
        finished.add(current)
      }

      if (group.length >= most) {
        yield group
        group = []
      }

      current = name
    }

    // Its file is on its way already, and writing it again would lose what is in there.
    if (finished.has(name)) {
      throw new Error(`The changes to ${name} have to come one after the other.`)
    }

    group.push(change)
  }

  if (group.length > 0) {
    yield group
  }
}

const parseOptional = (text: string | null | undefined, name: string) =>
  text === null || text === undefined ? null : parseManifest(text, name)

/**
 * Reads any file of the environment. All of them say when its first picture was approved. A new file has to say the same,
 * because the newest of the earlier environments is found by that.
 */
async function readFirst(files: ComponentFiles): Promise<BaselineManifest | null> {
  const name = (await files.list()).find((file) => file.endsWith(".json"))

  return name === undefined ? null : parseOptional((await files.read([name]))[0], name)
}

/** Puts the files of one environment together. Returns null if there are none. */
export function joinManifests(manifests: readonly BaselineManifest[]): BaselineManifest | null {
  const [first] = manifests

  return first
    ? {
        environment: first.environment,
        createdAt: manifests.reduce(
          (oldest, { createdAt }) => (createdAt < oldest ? createdAt : oldest),
          first.createdAt
        ),
        entries: Object.assign({}, ...manifests.map(({ entries }) => entries))
      }
    : null
}
