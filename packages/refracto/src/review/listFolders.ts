import { uniq } from "es-toolkit"

export interface RepositoryFolder {
  /** Such as `packages/ui`. */
  path: string
  name: string
  hasFolders: boolean
  hasStorybook: boolean
}

/** Lists the folders right inside another one, by name. An empty parent is the top of the repository. */
export function listFolders(
  files: readonly string[],
  storybookFolders: readonly string[],
  parent: string
): RepositoryFolder[] {
  const start = parent ? `${parent}/` : ""
  const inside = files.flatMap((file) => (file.startsWith(start) ? [file.slice(start.length).split("/")] : []))
  const names = uniq(inside.flatMap(([name, ...rest]) => (name && rest.length > 0 ? [name] : [])))
  const withFolders = new Set(inside.flatMap(([name, , ...rest]) => (rest.length > 0 ? [name] : [])))

  return names.toSorted().map((name) => ({
    path: start + name,
    name,
    hasFolders: withFolders.has(name),
    hasStorybook: storybookFolders.includes(start + name)
  }))
}
