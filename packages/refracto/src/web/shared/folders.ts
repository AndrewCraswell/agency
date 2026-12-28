/** Leaves out the owner, such as "web-ui" for "contoso/web-ui". */
export function nameOfRepository(path: string): string {
  return path.split("/").at(-1) ?? path
}

/** Says where a Storybook is, also when that is the top of the repository. */
export function describeFolder(folder: string): string {
  return folder || "Top of the repository"
}

/** The folders around another one, from the top of the repository down. */
export function pathTo(folder: string): string[] {
  const names = folder ? folder.split("/") : []

  return ["", ...names.map((_, index) => names.slice(0, index + 1).join("/"))]
}
