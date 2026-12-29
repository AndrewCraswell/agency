/** Repeats an option in a command that Refracto suggests. Empty when nobody typed it. */
export function repeatOption(name: string, value: string | number | undefined): string {
  if (value === undefined) {
    return ""
  }

  return ` --${name} ${quoteName(String(value))}`
}

/** Writes a name the way someone has to type it. */
export const quoteName = (text: string) => (/^[\w./@-]+$/.test(text) ? text : `"${text.replaceAll('"', "")}"`)

export const repeatProject = (project: string | undefined) => repeatOption("project", project)
