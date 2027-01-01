import type { WorkflowChoice } from "./model.ts"

const ACTION = "betterapps-hq/refracto-action/.github/workflows/review.yml@v0"
const USUAL_INDENT = "  "

/** What lets people start a workflow by hand. */
const MANUAL_START = "workflow_dispatch"

/** Text that YAML reads as it is, such as a branch or a web address. Everything else gets quotes. */
const PLAIN_VALUE = /^(?:https:\/\/)?[A-Za-z_][\w./@-]*$/

/** YAML reads these as something else than text. */
const YAML_WORD = /^(?:null|true|false|yes|no|on|off|y|n)$/i

/** The line that starts the list of triggers, with everything that stands on it. */
const TRIGGERS = /^((?:on|"on"|'on')\s*:)\s*(?!#)(.*?)(\s+#.*)?$/

/** Where a line of the triggers starts, without comments and empty lines. */
const TRIGGER_LINE = /^(\s*)(- )?[^\s#]/

/** The same line in parts: how far in it starts, what makes it an entry of a list, what it says, and a comment. */
const TRIGGER_PARTS = /^(\s*)(- )?(.*?)(\s+#.*)?$/

/** The name of a trigger as a whole, not as a part of a path or another name. */
const HAS_MANUAL_START = new RegExp(`(?:^|[\\s,{[])(["']?)${MANUAL_START}\\1\\s*(?:[,:}\\]]|$)`)

export interface WorkflowOptions extends WorkflowChoice {
  /** Empty for the top of the repository. */
  folder: string
  mainBranch: string
  /** Null when the runs stay on GitHub. */
  dashboardUrl: string | null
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

/** Whether people can start this workflow by hand. */
export function hasManualStart(file: string): boolean {
  const lines = file.split(/\r?\n/)
  const { start, end } = findTriggers(lines)
  const [, , value = ""] = TRIGGERS.exec(lines[start] ?? "") ?? []
  const below = lines.slice(start + 1, end)
  const indent = below.map((line) => TRIGGER_LINE.exec(line)?.[1]).find((found) => found !== undefined)

  // What is further in belongs to a trigger, such as the paths that it looks at.
  const names = below.filter((line) => TRIGGER_LINE.exec(line)?.[1] === indent)

  return [value, ...names].some((text) => HAS_MANUAL_START.test(text.replace(/\s#.*$/, "")))
}

/** Lets people start the workflow by hand, and leaves everything else in the file as it is. */
export function allowManualStart(file: string): string {
  if (hasManualStart(file)) {
    return file
  }

  const lines = file.split(/\r?\n/)
  const { start, end } = findTriggers(lines)
  const [, key = "", value = "", comment = ""] = TRIGGERS.exec(lines[start] ?? "") ?? []
  const join = (changed: readonly string[]) => changed.join(file.includes("\r\n") ? "\r\n" : "\n")

  if (!key) {
    return file
  }

  if (value) {
    return join(lines.with(start, `${key} ${addToValue(value)}${comment}`))
  }

  const first = lines.findIndex((line, index) => index > start && index < end && TRIGGER_LINE.test(line))
  const [, indent = USUAL_INDENT, dash = "", below = "", note = ""] = TRIGGER_PARTS.exec(lines[first] ?? "") ?? []

  // The value can also stand on the next line.
  if (below && !dash && (/^[[{]/.test(below) || !/:(?:\s|$)/.test(below))) {
    return join(lines.with(first, `${indent}${addToValue(below)}${note}`))
  }

  return join(lines.toSpliced(end, 0, `${indent}${dash}${MANUAL_START}${dash ? "" : ":"}`))
}

/** Adds the trigger to a list, to a group, or to a single name. */
function addToValue(value: string): string {
  if (value.startsWith("{")) {
    return value.replace(/^\{\s*/, `{ ${MANUAL_START}: {}, `)
  }

  return value.startsWith("[") ? value.replace(/^\[\s*/, `[${MANUAL_START}, `) : `[${value}, ${MANUAL_START}]`
}

/** Finds the lines that say when the workflow starts. The first one says "on". */
function findTriggers(lines: readonly string[]): { start: number; end: number } {
  const start = lines.findIndex((line) => TRIGGERS.test(line))
  // A list can be as far out as the line that it belongs to.
  const next = lines.findIndex((line, index) => index > start && /^[^\s#-]/.test(line))
  const isInside = (index: number) => index >= start && (next === -1 || index < next)
  const last = lines.findLastIndex((line, index) => isInside(index) && /^\s*[^\s#]/.test(line))

  return start === -1 ? { start: 0, end: 0 } : { start, end: last + 1 }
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
    // Lets people start a run from the dashboard.
    `  ${MANUAL_START}:`,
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
    // Each job can be added to a workflow whose other projects run standalone.
    plain(`${indent.repeat(2)}permissions:`),
    plain(`${indent.repeat(3)}contents: read`),
    plain(`${indent.repeat(3)}actions: read`),
    ...(dashboardUrl ? [plain(`${indent.repeat(3)}id-token: write`)] : []),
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
