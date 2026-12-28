/** Repeats an option in a command that Refracto suggests. Empty when nobody typed it. */
export function repeatOption(name: string, value: string | number | undefined): string {
  if (value === undefined) {
    return ""
  }

  const text = String(value)

  return ` --${name} ${/^[\w./@-]+$/.test(text) ? text : `"${text.replaceAll('"', "")}"`}`
}

export const repeatProject = (project: string | undefined) => repeatOption("project", project)
