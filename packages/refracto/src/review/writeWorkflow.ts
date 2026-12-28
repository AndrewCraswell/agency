const ACTION = "betterapps-hq/refracto-action/.github/workflows/review.yml@v0"
const USUAL_INDENT = "  "

/** Text that YAML reads as it is, such as a branch or a web address. Everything else gets quotes. */
const PLAIN_VALUE = /^(?:https:\/\/)?[A-Za-z_][\w./@-]*$/

/** YAML reads these as something else than text. */
const YAML_WORD = /^(?:null|true|false|yes|no|on|off|y|n)$/i

export interface WorkflowOptions {
  /** Empty for the top of the repository. */
  folder: string
  mainBranch: string
  /** Null when the runs stay on GitHub. */
  dashboardUrl: string | null
  /** "refracto" for Refracto's machines, or the address of someone's own. Null for those of GitHub. */
  captureOn: string | null
  /** What installs the packages, where the workflow can't tell. */
  install?: string
  /** What has to run each time before the Storybook is built. */
  beforeBuild?: string
  /** The file as it is in the repository. Null when there is none. */
  existing: string | null
}

export interface WorkflowLine {
  text: string
  /** What to look at: the line that depends on the machines, or a job that is new in an existing file. */
  isMarked: boolean
}

/** Writes the whole workflow file, or adds a job to the one that another project has already. */
export function writeWorkflow(options: WorkflowOptions): WorkflowLine[] {
  const lines = options.existing?.trimEnd().split(/\r?\n/) ?? []
  const start = lines.findIndex((line) => line.startsWith("jobs:"))

  if (start === -1) {
    return writeNewFile(options)
  }

  // Another section may follow the jobs, and the comments right above it belong to it.
  const next = lines.findIndex((line, index) => index > start && /^[^\s#]/.test(line))
  const end = lines.findLastIndex((line, index) => (next === -1 || index < next) && /^\s+[^\s#]/.test(line)) + 1
  const jobs = lines.slice(start + 1, end)
  const indent = jobs.map((line) => /^(\s+)[^\s#]/.exec(line)?.[1]).find(Boolean) ?? USUAL_INDENT
  const isJob = new RegExp(`^${indent}(["']?)([\\w-]+)\\1\\s*:`)
  const names = jobs.flatMap((line) => isJob.exec(line)?.[2] ?? [])
  const job = writeJob(options, nameJob(options.folder, names), indent)

  return [
    ...lines.slice(0, end).map(plain),
    plain(""),
    ...job.map(({ text }) => ({ text, isMarked: true })),
    ...lines.slice(end).map(plain)
  ]
}

/**
 * The whole file as it should be. When it has this project's job already, only the place where its pictures are taken
 * changes, so nobody loses what they added to the job.
 */
export function updateWorkflow(options: WorkflowOptions): string {
  const { existing } = options
  const text = (existing && changeCaptureOn(existing, options)) ?? joinLines(writeWorkflow(options))

  // Otherwise, a pull request would change each line of the file.
  return existing?.includes("\r\n") ? text.replaceAll(/\r?\n/g, "\r\n") : text
}

/** Returns null when no job belongs to the project. */
function changeCaptureOn(file: string, { dashboardUrl, captureOn }: WorkflowOptions): string | null {
  const lines = file.split(/\r?\n/)
  const at = lines.findIndex((line) => dashboardUrl !== null && readSetting(line, "dashboard") === dashboardUrl)
  const indent = /^\s+/.exec(lines[at] ?? "")?.[0]

  if (indent === undefined) {
    return null
  }

  // The settings of a job stand together. A longer one goes on in lines that are further in, and a comment can stand anywhere.
  const isOutside = (line: string) => /^\s*[^\s#]/.test(line) && !line.startsWith(indent)
  const start = lines.findLastIndex((line, index) => index < at && isOutside(line)) + 1
  const next = lines.findIndex((line, index) => index > at && isOutside(line))
  const end = next === -1 ? lines.length : next

  const old = lines.findIndex((line, index) => index >= start && index < end && line.startsWith(`${indent}capture-on:`))

  const setting = captureOn === null ? [] : [`${indent}capture-on: ${quote(captureOn)}`]

  return (old === -1 ? lines.toSpliced(at + 1, 0, ...setting) : lines.toSpliced(old, 1, ...setting)).join("\n")
}

/** Reads a setting that fits on its line, with or without quotes. */
function readSetting(line: string, name: string): string | null {
  const [, key, , value = null] = /^\s+([\w-]+):\s*(["']?)(.*?)\2\s*(?:\s#.*)?$/.exec(line) ?? []

  return key === name ? value : null
}

export function joinLines(lines: readonly WorkflowLine[]): string {
  return `${lines.map(({ text }) => text).join("\n")}\n`
}

function writeNewFile(options: WorkflowOptions): WorkflowLine[] {
  const start = [
    "name: Refracto",
    "",
    "on:",
    "  pull_request:",
    "  push:",
    `    branches: [${quote(options.mainBranch)}]`,
    "",
    "permissions:",
    "  contents: read",
    // The dashboard knows by it which repository a run comes from.
    ...(options.dashboardUrl ? ["  id-token: write"] : []),
    "",
    "jobs:"
  ]

  return [...start.map(plain), ...writeJob(options, nameJob(options.folder, []), USUAL_INDENT)]
}

function writeJob(options: WorkflowOptions, name: string, indent: string): WorkflowLine[] {
  const { folder, dashboardUrl, captureOn, install, beforeBuild } = options

  const settings = [
    ["folder", folder],
    ["install", install],
    ["before-build", beforeBuild],
    ["dashboard", dashboardUrl],
    ["capture-on", captureOn]
  ] as const

  const lines = settings.flatMap(([key, value]) =>
    value ? [{ text: `${indent.repeat(3)}${key}: ${quote(value)}`, isMarked: key === "capture-on" }] : []
  )

  return [
    plain(`${indent}${name}:`),
    plain(`${indent.repeat(2)}uses: ${ACTION}`),
    ...(lines.length > 0 ? [plain(`${indent.repeat(2)}with:`)] : []),
    ...lines
  ]
}

/** Names a job after its folder. GitHub only takes letters, digits, "-", and "_", and no digit at the start. */
export function nameJob(folder: string, taken: readonly string[]): string {
  const name =
    folder
      .split("/")
      .at(-1)
      ?.replaceAll(/[^\w-]+/g, "-")
      .replace(/^[-\d]+/, "")
      .replace(/-+$/, "") || "refracto"

  // YAML would read the name of the job as something else, too.
  const readable = YAML_WORD.test(name) ? `${name}-storybook` : name
  let free = readable

  for (let count = 2; taken.includes(free); count++) {
    free = `${readable}-${count}`
  }

  return free
}

/**
 * Puts a value in quotes where YAML could read it as something else. In quotes, a line break is only "\n", so no value can
 * add lines of its own to the file.
 */
function quote(value: string): string {
  return PLAIN_VALUE.test(value) && !YAML_WORD.test(value) ? value : JSON.stringify(value)
}

function plain(text: string): WorkflowLine {
  return { text, isMarked: false }
}
