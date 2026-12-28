import type { Box } from "@better-apps/refracto/contracts/runRecord"
import { plural } from "@better-apps/refracto/plural"
import { cropPicture, findCloseUp, findLineWidth, outlineAreas, zoomIn, type Size } from "../terminal/cropPicture.ts"
import { countPictureRows, FEWEST_PICTURE_ROWS, findShownHeight, type Pixels } from "../terminal/scalePicture.ts"
import type { Terminal } from "../terminal/terminal.ts"
import { drawIssuePicture, listIssueLines, type IssueOnScreen } from "./drawIssue.ts"
import { drawBar, formatPercent, FULL_DIFFERENCE, STATES, type StoryState } from "./drawResult.ts"
import { listPictureFiles } from "./listFiles.ts"
import { createPage, measure, wrap, wrapParts, type NextCommand, type Page } from "./page.ts"

/** What a story looks like in one mode. */
export interface ModeOfStory {
  mode: string
  /** The pictures are of this mode. */
  isShown: boolean
  states: readonly StoryState[]
  /** How much of the picture differs, from 0 to 1. Null when nothing does, or when there was nothing to compare. */
  share: number | null
  areas: readonly Box[]
  sizeChanged: boolean
  /** The width and height of the picture in pixels, if it differs. */
  size: readonly [width: number, height: number] | null
}

/** Why a story failed, or why its accessibility check didn't finish. */
export interface StoryProblem {
  title: string
  message: readonly string[]
  /** The line of the story's file that failed. */
  place: string | null
  /** What the message doesn't say. */
  facts: readonly { label: string; value: string }[]
  /** Empty when it is the same in every mode. */
  modes: readonly string[]
}

export interface StoryView {
  /** What someone typed: the story, or the story in one mode. */
  name: string
  id: string
  file: string | null
  /** When the run started, such as "2 hours ago". */
  age: string
  states: readonly StoryState[]
  modes: readonly ModeOfStory[]
  before: Pixels | null
  after: Pixels | null
  difference: Pixels | null
  /** The parts of the picture that differ, the largest first. */
  areas: readonly Box[]
  /** The area that someone asked for, counted from 1. */
  area: number | null
  /** Relative to the project, with forward slashes. */
  files: readonly string[]
  note: string | null
  problems: readonly StoryProblem[]
  hasPassedTest: boolean
  issues: readonly IssueOnScreen[]
  hasNewIssues: boolean
  /** How many issues someone ignored, now or earlier. */
  ignoredIssues: number
  /** Someone wants to know about accessibility, and the check finished. */
  wasChecked: boolean
  /** What nobody has decided on yet. */
  toDecide: { image: boolean; violations: boolean }
  /** Only another version of the code can pass. */
  needsFix: boolean
  /** The review app has this story. */
  canOpen: boolean
  /** The options that name the run again in the next command, with a space in front. Empty for the newest one here. */
  options: string
  /** The same for a decision, with the ID of the run. */
  decideOptions: string
  /** Where the dashboard shows this story, if the run is from there. */
  address: string | null
}

/** The part of a large picture that people see up close, next to a small one of the whole page. */
interface CloseUpPlan {
  shown: readonly Box[]
  /** Counted from 1. Null when every area is in the same part. */
  number: number | null
}

interface LabelledPicture {
  label: string
  picture: Pixels
}

/** With fewer rows, there is only room for text. */
const LOW_ROWS = 18

/** With fewer rows, the pictures need the line that names the file. */
const ROWS_FOR_FILE = 30

const MOST_PICTURE_ROWS = 14
const MOST_ISSUE_PICTURE_ROWS = 10

/** The command line before and after what this draws. */
const ROWS_AROUND = 2

const PICTURE_GAP = 2

/** The small picture of the whole page, as a share of the width. */
const MAP_SHARE = 0.3
const NARROW_MAP_COLUMNS = 20
const MAP_GAP = 4

/** In a narrow window, a part is as wide as the window, so it needs fewer rows. */
const NARROW_PART_ROWS = 6

const CURRENT_AREA: Color = [226, 44, 70]
const OTHER_AREA: Color = [214, 140, 0]

type Color = [red: number, green: number, blue: number]

const MOST_BAR_COLUMNS = 40
const FEWEST_BAR_COLUMNS = 10

const MOST_MESSAGE_LINES = 6

/** The columns of a word such as "Expected" in front of a value. */
const LABEL_COLUMNS = 10

/** Draws everything about one story: its pictures, how much each mode changed, its test, and its accessibility issues. */
export function drawStory(view: StoryView, terminal: Terminal): string {
  const page = createPage(terminal)
  const hasPictures = terminal.pictures !== null && terminal.rows >= LOW_ROWS && (view.after ?? view.before) !== null
  const closeUp = hasPictures ? planCloseUp(page, view, terminal) : null

  page.line()
  drawTitle(page, view, terminal)
  page.line()

  // What is below decides how much room is left for the pictures.
  const below = createPage(terminal)
  drawModes(below, view, { hasPictures, closeUp })
  drawFiles(below, view, hasPictures)
  drawNote(below, view)
  drawProblems(below, view)
  drawIssues(below, view)
  drawChecks(below, view)
  drawAddress(below, view)
  below.next(listNext(view, { hasPictures, closeUp }))

  if (hasPictures) {
    const room = terminal.isInteractive ? terminal.rows - page.height - below.height - ROWS_AROUND : Infinity
    drawPictures(page, view, terminal, { closeUp, room })
    page.line()
  }

  return [...page.lines, ...below.lines].join("\n").trimEnd()
}

/** Writes the name on as many lines as it needs. In a narrow window, the states are below it. */
function drawTitle(page: Page, { age, file, id, issues, hasNewIssues, states }: StoryView, terminal: Terminal): void {
  const { style, width, size } = page
  const isNarrow = size === "narrow"
  const indent = style.hasColor && terminal.hasSymbols ? "    " : ""

  const tags = states
    .map((state) => {
      const { label, tone } = STATES[state]
      const text = state === "accessibility" && issues.length > 0 ? countIssues(issues.length, hasNewIssues) : label

      // Dark text can't be read on such a dark color.
      return tone === "off" ? style.text(text, "dim") : style.tag(text, tone)
    })
    .join(style.hasColor ? " " : ", ")

  const room = width - indent.length - (isNarrow ? 0 : measure(tags) + 2)
  const [first = "", ...others] = wrap(id, room)
  page.heading(first, isNarrow ? "" : tags)
  others.forEach((part) => page.line(`${indent}${style.bold(part)}`))

  if (isNarrow) {
    page.line(`${indent}${tags}`)
  } else if (terminal.rows >= ROWS_FOR_FILE) {
    page.line(`${indent}${style.text(file ?? "", "dim")}`, style.text(age, "dim"))
  }
}

function countIssues(count: number, isNew: boolean): string {
  return plural(count, isNew ? "new issue" : "issue")
}

/** Finds what to show up close. Null when the whole pictures show the difference just as well. */
function planCloseUp(page: Page, view: StoryView, { character }: Terminal): CloseUpPlan | null {
  const { area, areas, before, after } = view

  if (!before || !after || areas.length === 0) {
    return null
  }

  if (area !== null) {
    return { shown: [areas[area - 1]!], number: area }
  }

  const place = {
    // In a narrow window, the difference has a line for itself.
    width: (page.size === "narrow" ? page.width : findColumns(page, 3)) * character.width,
    height: MOST_PICTURE_ROWS * character.height
  }

  const closeUp = findCloseUp(findCommonSize([before, after]), areas, place)

  if (!closeUp) {
    return null
  }

  return closeUp.hasEveryArea ? { shown: areas, number: null } : { shown: areas.slice(0, 1), number: 1 }
}

/** How wide each of these pictures is when they are next to each other. */
function findColumns({ width }: Page, count: number): number {
  return Math.floor((width - PICTURE_GAP * (count - 1)) / count)
}

function findCommonSize(pictures: readonly Pixels[]): Size {
  return {
    width: Math.max(...pictures.map(({ width }) => width)),
    height: Math.max(...pictures.map(({ height }) => height))
  }
}

function drawPictures(
  page: Page,
  view: StoryView,
  terminal: Terminal,
  { closeUp, room }: { closeUp: CloseUpPlan | null; room: number }
): void {
  const { after, before, difference, issues, states } = view

  if (closeUp && before && after) {
    drawCloseUp(page, view, { before, after, closeUp }, terminal, room)

    return
  }

  const outlined = issues.some(({ boxes }) => boxes.length > 0) && before === null ? after : null

  if (outlined) {
    const rows = Math.max(FEWEST_PICTURE_ROWS, Math.min(MOST_ISSUE_PICTURE_ROWS, room))
    drawIssuePicture(page, outlined, issues, terminal, rows)

    return
  }

  const pictures = [
    { label: "Before", picture: before },
    { label: "After", picture: after },
    { label: "Difference", picture: difference }
  ].filter((shown): shown is LabelledPicture => shown.picture !== null)

  const isAlone = pictures.length === 1 && !states.includes("removed")
  // A story with only one picture has nothing before or after it.
  const labelled = isAlone ? [{ ...pictures[0]!, label: "" }] : pictures
  const isNarrow = page.size === "narrow"
  const groups = isNarrow && labelled.length === 3 ? [labelled.slice(0, 2), labelled.slice(2)] : [labelled]
  drawGroups(page, groups, terminal, room)
}

/** Draws pictures next to each other, and each group below the one before it. */
function drawGroups(
  page: Page,
  groups: readonly (readonly LabelledPicture[])[],
  terminal: Terminal,
  room: number
): void {
  const { style } = page
  const { character } = terminal
  const all = groups.flat()
  const size = findCommonSize(all.map(({ picture }) => picture))
  // Every group has labels above it, and an empty line before the next one.
  const rowsForEach = Math.floor((room - groups.length * 2 + 1) / groups.length)
  const mostRows = Math.max(FEWEST_PICTURE_ROWS, Math.min(MOST_PICTURE_ROWS, rowsForEach))

  for (const [index, group] of groups.entries()) {
    // One picture can use the place of the others, too.
    const columns =
      all.length === 1
        ? Math.min(page.width, Math.max(findColumns(page, 2), Math.ceil(size.width / character.width)))
        : findColumns(page, group.length)

    const place = { width: columns * character.width, height: mostRows * character.height }
    const isCut = all.length === 1 && findShownHeight(size, place.width, place.height) < size.height

    const placed = group.map(({ picture }, position) => ({
      picture:
        picture.width === size.width && picture.height === size.height
          ? picture
          : // Pictures of the same size are easier to compare.
            cropPicture(picture, [0, 0, size.width, size.height]),
      column: position * (columns + PICTURE_GAP),
      columns,
      rows: Math.min(mostRows, countPictureRows(size, columns, character)),
      hasBorder: true,
      isWhole: all.length > 1
    }))

    if (index > 0) {
      page.line()
    }

    const labels = group.map(({ label }) => style.bold(label))

    if (group.some(({ label }) => label !== "") || isCut) {
      page.line(alignLabels(labels, columns + PICTURE_GAP), isCut ? style.text("Only the top", "dim") : "")
    }

    page.pictures(placed)
  }
}

/** Puts each label above its picture. */
function alignLabels(labels: readonly string[], columns: number): string {
  return labels.reduce(
    (line, label, index) => `${line}${" ".repeat(Math.max(0, index * columns - measure(line)))}${label}`,
    ""
  )
}

/** Draws the whole page small, and the part that changed up close. */
function drawCloseUp(
  page: Page,
  view: StoryView,
  { before, after, closeUp }: { before: Pixels; after: Pixels; closeUp: CloseUpPlan },
  terminal: Terminal,
  room: number
): void {
  const { style, width } = page
  const { character } = terminal
  const isNarrow = page.size === "narrow"
  const mostMapColumns = isNarrow ? NARROW_MAP_COLUMNS : Math.floor(width * MAP_SHARE)
  const highestMap = Math.min(MOST_PICTURE_ROWS, countPictureRows(after, mostMapColumns, character))
  // Both parts have a label above them. In a narrow window, they also have an empty line there.
  const roomForParts = isNarrow ? room - highestMap - 4 : Math.min(MOST_PICTURE_ROWS, room) - 2
  const mostPartRows = isNarrow ? NARROW_PART_ROWS : MOST_PICTURE_ROWS
  const partRows = Math.max(FEWEST_PICTURE_ROWS, Math.min(mostPartRows, Math.floor(roomForParts / 2)))
  const mapRows = isNarrow ? highestMap : (partRows + 1) * 2
  const mapColumns = findMapColumns(after, mostMapColumns, mapRows, character)
  const partColumn = isNarrow ? 0 : mapColumns + MAP_GAP
  const partColumns = width - partColumn

  const [left, top, ...size] = zoomIn(findCommonSize([before, after]), closeUp.shown, {
    width: partColumns * character.width,
    height: partRows * character.height
  })

  const map = {
    picture: outlineChanges(after, view.areas, closeUp, { columns: mapColumns, terminal }),
    column: 0,
    columns: mapColumns,
    rows: mapRows,
    hasBorder: true,
    isWhole: true
  }

  const [partBefore, partAfter] = [before, after].map((picture) => ({
    picture: cropPicture(picture, [left, top, ...size]),
    column: partColumn,
    columns: partColumns,
    rows: partRows,
    hasBorder: true,
    isWhole: true
  }))

  const counter =
    closeUp.number === null
      ? style.text("Up close", "dim")
      : `${style.tag(String(closeUp.number), "failed")} ${style.text(`of ${plural(view.areas.length, "area")}`, "dim")}`

  if (!isNarrow) {
    page.pictures(
      [map, { ...partBefore!, row: 1 }, { ...partAfter!, row: partRows + 2 }],
      [
        { left: style.bold("Before"), right: counter },
        ...Array.from({ length: partRows }, () => null),
        { left: style.bold("After") }
      ],
      partColumn
    )

    return
  }

  const [shown] = view.modes

  const facts =
    view.modes.length === 1 && shown
      ? [null, { left: style.bold(shown.mode) }, { left: describeShare(page, shown.share) }]
      : []

  page.pictures([map], [{ left: counter }, ...facts])
  page.line()
  page.line(style.bold("Before"))
  page.pictures([partBefore!])
  page.line()
  page.line(style.bold("After"))
  page.pictures([partAfter!])
}

function describeShare({ style }: Page, share: number | null): string {
  return share === null ? "" : `${style.bold(formatPercent(share))} ${style.text("changed", "dim")}`
}

/** A page that is much higher than wide gets a narrower place, so that the part up close has more room. */
function findMapColumns(picture: Pixels, mostColumns: number, rows: number, character: Terminal["character"]): number {
  const columns = Math.ceil((picture.width * rows * character.height) / picture.height / character.width)

  return Math.min(mostColumns, Math.max(FEWEST_PICTURE_ROWS * 2, columns))
}

/** Draws lines around what changed: red for the part that is up close, and orange for the others. */
function outlineChanges(
  picture: Pixels,
  areas: readonly Box[],
  { shown }: CloseUpPlan,
  { columns, terminal }: { columns: number; terminal: Terminal }
): Pixels {
  const scale = Math.min(1, (columns * terminal.character.width) / picture.width)
  const isUpClose = (area: Box) => shown.includes(area)

  return outlineAreas(
    picture,
    // The red lines come last, so nothing covers them.
    [...areas.filter((area) => !isUpClose(area)), ...shown].map((box) => ({
      box,
      color: isUpClose(box) ? CURRENT_AREA : OTHER_AREA
    })),
    findLineWidth(scale, terminal)
  )
}

/** Says for each mode how much it changed. */
function drawModes(
  page: Page,
  { modes, states }: StoryView,
  { closeUp, hasPictures }: { closeUp: CloseUpPlan | null; hasPictures: boolean }
): void {
  const { style, width } = page
  const isNarrow = page.size === "narrow"
  const [first] = modes

  // In a narrow window, it is next to the small picture of the page.
  const isSaid = isNarrow && closeUp !== null

  // The only mode of a story is worth a line when there is a difference to measure.
  if (modes.length === 1 && (isSaid || first?.share === null)) {
    return
  }

  const hasMarker = hasPictures && modes.length > 1
  const isSame = modes.every((mode) => describeStates(mode) === describeStates(first!))

  const rows = modes.map((mode) => {
    const isBold = mode.isShown && hasMarker
    const marker = isBold ? `${style.text(style.symbols.next, "next")} ` : "  "

    return {
      mode,
      name: `${hasMarker ? marker : ""}${isBold ? style.bold(mode.mode) : mode.mode}`,
      percent: mode.share === null ? "" : formatPercent(mode.share),
      detail: describeMode(mode, { isLarge: closeUp !== null, hasState: !isSame || states.length > 1 })
    }
  })

  if (isNarrow) {
    rows.forEach(({ detail, mode, name, percent }) =>
      page.line(name, mode.share === null ? style.text(detail, "dim") : style.bold(percent))
    )
    page.line()

    return
  }

  const nameColumns = Math.max(...rows.map(({ name }) => measure(name))) + 4
  const percentColumns = Math.max(...rows.map(({ percent }) => percent.length))
  const detailColumns = Math.max(...rows.map(({ detail }) => measure(detail)))
  const room = width - nameColumns - percentColumns - detailColumns - 5
  const barColumns = room < FEWEST_BAR_COLUMNS ? 0 : Math.min(MOST_BAR_COLUMNS, room)

  for (const { detail, mode, name, percent } of rows) {
    const start = `${name}${" ".repeat(nameColumns - measure(name))}`

    if (mode.share === null) {
      page.line(`${start}${style.text(detail, "dim")}`.trimEnd())
    } else {
      const bar = barColumns > 0 ? `${drawBar(page, barColumns, mode.share / FULL_DIFFERENCE, "changed")}  ` : ""
      const space = " ".repeat(percentColumns - percent.length + 3)
      page.line(`${start}${bar}${style.bold(percent)}${space}${style.text(detail, "dim")}`)
    }
  }

  page.line()
}

function describeStates({ states }: ModeOfStory): string {
  return states.map((state) => STATES[state].label).join(", ")
}

/** Says where a mode changed. In a large picture, its size says more. */
function describeMode(mode: ModeOfStory, { hasState, isLarge }: { hasState: boolean; isLarge: boolean }): string {
  const { areas, share, size, sizeChanged, states } = mode

  if (share === null) {
    return hasState ? describeStates(mode) : ""
  }

  // That it changed is there to see.
  const decisions = hasState ? states.filter((state) => state === "approved" || state === "rejected") : []

  const [area] = areas
  const where = area && areas.length === 1 ? `one area, ${area[2]} by ${area[3]}` : plural(areas.length, "area")
  const what = isLarge && size ? size.join(" by ") : where

  return [what, ...(sizeChanged ? ["size changed"] : []), ...decisions].join(", ")
}

function drawFiles(page: Page, { files }: StoryView, hasPictures: boolean): void {
  if (hasPictures || files.length === 0) {
    return
  }

  listPictureFiles(page, files).forEach((line) => page.line(line))
  page.line()
}

function drawNote(page: Page, { note }: StoryView): void {
  if (note !== null) {
    wrap(note, page.width).forEach((line) => page.line(page.style.text(line, "dim")))
    page.line()
  }
}

/** Says why the story failed, the way its test says it. */
function drawProblems(page: Page, { problems }: StoryView): void {
  const { style, width } = page
  const indent = "  "

  for (const { facts, message, modes, place, title } of problems) {
    const heading = `${style.text(style.symbols.wrong, "failed")} ${style.bold(title)}`
    const where = modes.length === 0 ? "" : style.text(`in ${modes.join(", ")}`, "dim")
    const end = place === null ? "" : style.text(place, "dim")
    const start = where === "" ? heading : `${heading} ${where}`
    const fits = measure(start) + measure(end) + 2 <= width
    page.line(fits ? start : heading, fits ? end : "")

    if (!fits && modes.length > 0) {
      wrap(`In ${modes.join(", ")}`, width - indent.length).forEach((line) =>
        page.line(`${indent}${style.text(line, "dim")}`)
      )
    }

    const lines = message.flatMap((line) => wrap(line, width - indent.length))
    lines.slice(0, MOST_MESSAGE_LINES).forEach((line) => page.line(`${indent}${line}`))

    if (lines.length > MOST_MESSAGE_LINES) {
      page.line(`${indent}${style.text(style.symbols.more, "dim")}`)
    }

    for (const { label, value } of facts) {
      wrap(value, width - indent.length - LABEL_COLUMNS).forEach((line, index) =>
        page.line(`${indent}${style.text((index === 0 ? label : "").padEnd(LABEL_COLUMNS), "dim")}${line}`)
      )
    }

    if (!fits && place !== null) {
      wrap(place, width - indent.length).forEach((line) => page.line(`${indent}${style.text(line, "dim")}`))
    }

    page.line()
  }
}

function drawIssues(page: Page, { issues }: StoryView): void {
  for (const issue of issues) {
    listIssueLines(page, issue).forEach((line) => page.line(...line))
    page.line()
  }
}

/** Says what is fine. */
function drawChecks(page: Page, view: StoryView): void {
  const { style, width } = page
  const { hasPassedTest, ignoredIssues, issues, problems, wasChecked } = view
  const isIgnored = ignoredIssues > 0

  const checks = [
    ...(hasPassedTest && problems.length === 0 ? ["Test passed"] : []),
    ...(wasChecked && issues.length === 0
      ? [isIgnored ? plural(ignoredIssues, "ignored accessibility issue") : "No accessibility issues"]
      : [])
  ]

  if (checks.length > 0) {
    const parts = checks.map((text) => `${style.text(style.symbols.done, "good")} ${text}`)
    wrapParts(parts, width, " ".repeat(6)).forEach((line) => page.line(line))
    page.line()
  }
}

function drawAddress(page: Page, { address }: StoryView): void {
  if (address !== null) {
    page.sentence(`See it in the dashboard: ${address}`)
    page.line()
  }
}

/** Says what someone can do now. */
function listNext(
  view: StoryView,
  { closeUp, hasPictures }: { closeUp: CloseUpPlan | null; hasPictures: boolean }
): NextCommand[] {
  const { areas, canOpen, id, name, needsFix, options, decideOptions, toDecide } = view
  const number = closeUp?.number ?? areas.length
  const hasMore = number < areas.length
  const isLarge = closeUp !== null
  const reason = isLarge ? "See it at full size" : "See the pictures in the browser"
  const open = canOpen && (isLarge || !hasPictures) ? [{ command: `refracto open ${id}`, reason }] : []

  if (hasMore) {
    return [{ command: `refracto show ${name}${options} --area ${number + 1}`, reason: "See the next change" }, ...open]
  }

  return [
    ...open,
    ...(toDecide.image ? [{ command: `refracto approve ${name}${decideOptions}`, reason: "" }] : []),
    ...(toDecide.image || toDecide.violations
      ? [{ command: `refracto reject ${name}${decideOptions}`, reason: "" }]
      : []),
    ...(toDecide.violations
      ? [{ command: `refracto ignore ${name}${decideOptions} --reason "Fix is planned"`, reason: "" }]
      : []),
    ...(needsFix ? [{ command: `refracto run ${name}`, reason: "Check again after a fix" }] : [])
  ]
}
