import { wrap, wrapParts, type Page } from "./page.ts"

/** Says where the pictures of a story are: their folder, and their names. */
export function listPictureFiles(page: Page, files: readonly string[]): string[] {
  const { style } = page
  const [first] = files

  return first === undefined
    ? []
    : [
        style.bold("Pictures"),
        ...wrap(`${first.split("/").slice(0, -1).join("/")}/`, page.width).map((part) => style.text(part, "dim")),
        ...listFileNames(page, files)
      ]
}

export function listFileNames({ style, width }: Page, files: readonly string[]): string[] {
  return wrapParts(
    files.map((file) => style.text(file.split("/").at(-1)!, "new")),
    width,
    "   "
  )
}
