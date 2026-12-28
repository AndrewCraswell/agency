import type { Box } from "@better-apps/refracto/contracts/runRecord"
import { plural } from "@better-apps/refracto/plural"
import { cropPicture, findCloseUp, outlineAreas, type CloseUp } from "../terminal/cropPicture.ts"
import { findShownHeight, type Pixels } from "../terminal/scalePicture.ts"
import type { Terminal } from "../terminal/terminal.ts"
import { formatPercent, STATES } from "./drawResult.ts"
import { createPage, cut, measure, wrap, type Page } from "./page.ts"
import { scrollBlocks } from "./scrollBlocks.ts"
import type { Tone } from "./style.ts"

export type StepDecision = "approved" | "ignored" | "rejected"

/** A picture of a story in one mode. Each one is a decision of its own. */
export interface PictureStep {
  kind: "picture"
  id: string
  state: "changed" | "new" | "removed"
  mode: string
  /** Every mode of the story that has a picture to decide on. */
  modes: readonly string[]
  before: Pixels | null
  after: Pixels | null
  difference: Pixels | null
  areas: readonly Box[]
  /** How much of the picture differs, from 0 to 1. */
  share: number | null
  sizeChanged: boolean
  /** Relative to the project, with forward slashes. */
  files: readonly string[]
  note: string | null
}

export interface IssueInReview {
  title: string
  rule: string
  /** Such as "1.4.3 AA". */
  standard: string | null
  impact: string
  /** The first element that breaks the rule. */
  html: string
  elements: number
  /** Where they are in the picture of the step. */
  boxes: readonly Box[]
  /** The modes that have it, or null when it is in the picture of the step. */
  onlyIn: string | null
}

/** The new accessibility issues of a story, in all of its modes. */
export interface IssuesStep {
  kind: "issues"
  id: string
  modes: readonly string[]
  picture: Pixels | null
  files: readonly string[]
  issues: readonly IssueInReview[]
}

/** Stories that look the same as before a browser upgrade. */
export interface MatchingStep {
  kind: "matching"
  stories: number
  note: string | null
}

export interface ReviewView {
  title: string
  /** Counted from 0. */
  position: number
  /** One for each step, or null as long as nobody decided. */
  decisions: readonly (StepDecision | null)[]
  step: IssuesStep | MatchingStep | PictureStep
  showsDifference: boolean
  /** Which line of the issues comes first, counted from 0. The ones before it are out of sight. */
  firstLine: number
  /** What went wrong with the last key, in place of the note of the step. */
  problem: string | null
  /** What the last line offers: the keys, those that didn't fit, or the reasons to ignore an issue. */
  offer: "keys" | "more" | "reasons"
  reasons: readonly string[]
}

interface OfferedKey {
  name: string
  label: string
}

interface LabelledPicture {
  label: string
  isMain: boolean
  picture: Pixels
}

type Impact = "critical" | "moderate" | "serious"

const DECISIONS: Readonly<Record<StepDecision, { label: string; tone: Tone }>> = {
  approved: { label: "Approved", tone: "good" },
  ignored: { label: "Ignored", tone: "good" },
  rejected: { label: "Rejected", tone: "failed" }
}

const IMPACTS: Readonly<Record<Impact, { label: string; tone: Tone; color: [number, number, number] }>> = {
  critical: { label: "Critical", tone: "failed", color: [226, 44, 70] },
  serious: { label: "Serious", tone: "changed", color: [214, 140, 0] },
  moderate: { label: "Moderate", tone: "new", color: [17, 140, 220] }
}

/** With fewer rows, there is only room for text. */
const LOW_ROWS = 18

const FEWEST_PICTURE_ROWS = 4
const MOST_ISSUE_PICTURE_ROWS = 10
const PICTURE_GAP = 2
const KEY_GAP = "  "

/** The columns of the impact, in front of an issue. */
const IMPACT_COLUMNS = 12

/** With this many rows or fewer, the line that counts the other issues has no empty line above it. */
const FEW_ISSUE_ROWS = 4

/** How wide a line is on the screen, however large its picture is. */
const LINE_WIDTH = 3

/** Where the arrows up and down lead from here, counted in lines of the issues. Null where there is nothing more. */
export interface IssueScroll {
  up: number | null
  down: number | null
}

/** Draws one step of a review. It never has more lines than the window. */
export function drawReview(view: ReviewView, terminal: Terminal): string {
  return layOutReview(view, terminal).text
}

interface DrawnReview {
  text: string
  scroll: IssueScroll
}

/** Draws one step, and says where people can go from there. */
export function layOutReview(view: ReviewView, terminal: Terminal): DrawnReview {
  const { step } = view
  const page = createPage(terminal)
  const { style } = page
  const isLow = terminal.rows < LOW_ROWS
  const keys = drawKeys(page, view, terminal)
  let scroll: IssueScroll = { up: null, down: null }

  page.line()
  drawHeading(page, view, isLow)
  page.line()

  const stepNote = step.kind === "picture" ? step.note : null
  const note = wrap(view.problem ?? stepNote ?? "", page.width).filter((line) => line !== "")
  // Below the content are the note, an empty line, the rule, and the keys.
  const below = keys.length + 2 + (note.length > 0 ? note.length + 1 : 0)

  if (step.kind === "picture") {
    drawPictureStep(page, view, step, terminal, { isLow, below })
  } else if (step.kind === "issues") {
    scroll = drawIssuesStep(page, view, step, terminal, { isLow, below })
  } else {
    const title = `${plural(step.stories, "picture looks", "pictures look")} the same as before`
    wrap(title, page.width).forEach((line) => page.line(style.bold(line)))

    if (step.note) {
      page.sentence(step.note)
    }
  }

  const contentRows = page.height

  if (note.length > 0) {
    page.line()
    note.forEach((line) => page.line(style.text(line, "dim")))
  }

  page.line()
  page.line(style.area(style.symbols.rule.repeat(page.width), "off"))
  keys.forEach((line) => page.line(line))

  // In a very low window, the content loses its last lines, because nobody can answer without the keys.
  const footer = page.lines.slice(contentRows)
  const content = page.lines.slice(0, Math.min(contentRows, Math.max(0, terminal.rows - footer.length)))

  return { text: [...content, ...footer].slice(-terminal.rows).join("\n"), scroll }
}

/** A low window only has room for what the question is about. */
function drawHeading(page: Page, view: ReviewView, isLow: boolean): void {
  const { decisions, position, step, title } = view
  const { style } = page
  const counter = `${style.bold(String(position + 1))}${style.text(` of ${decisions.length}`, "dim")}`

  if (isLow && step.kind !== "matching") {
    drawName(page, step.id, [...listDecision(page, view), counter].join("  "))

    return
  }

  page.heading(title, counter)

  if (!isLow) {
    page.line()
    drawDecisions(page, view)
  }
}

/** Writes a name on as many lines as it needs, with something else at the right end of the first one. */
function drawName({ line, style, width }: Page, name: string, right: string): void {
  const [first = "", ...others] = wrap(name, width - measure(right) - 2)
  line(style.bold(first), right)
  others.forEach((part) => line(style.bold(part)))
}

function listDecision({ style }: Page, { decisions, position }: ReviewView): string[] {
  const decision = decisions[position]

  return decision ? [style.tag(DECISIONS[decision].label, DECISIONS[decision].tone)] : []
}

/** Shows what is decided: as one block for each step, or as a sentence when colors can't show it. */
function drawDecisions(page: Page, { decisions, position }: Pick<ReviewView, "decisions" | "position">): void {
  const { style, width } = page
  const count = decisions.length

  if (!style.hasColor || style.symbols.dot === "") {
    const found = (["approved", "rejected", "ignored"] as const).flatMap((decision) => {
      const number = decisions.filter((other) => other === decision).length

      return number > 0 ? [`${number} ${decision}`] : []
    })

    page.sentence([...found, `${decisions.filter((decision) => decision === null).length} left`].join(", "))

    return
  }

  const findTone = (first: number, last: number): Tone => {
    const part = decisions.slice(first, last)

    if (position >= first && position < last) {
      return "strong"
    }

    if (part.includes(null)) {
      return "off"
    }

    return part.includes("rejected") ? "failed" : "good"
  }

  // Without room for a gap between them, a block stands for several steps.
  const hasGaps = count * 2 - 1 <= width
  const blocks = hasGaps ? count : width

  const line = Array.from({ length: blocks }, (_block, index) => {
    if (!hasGaps) {
      const first = Math.floor((index * count) / width)

      return style.area(
        style.symbols.area,
        findTone(first, Math.max(first + 1, Math.floor(((index + 1) * count) / width)))
      )
    }

    const [start, end] = [index, index + 1].map((edge) => Math.round((edge * (width + 1)) / count))

    return style.area(style.symbols.area.repeat(end! - start! - 1), findTone(index, index + 1))
  })

  page.line(line.join(hasGaps ? " " : ""))
}

function drawTitle(page: Page, view: ReviewView, id: string, tag: string): void {
  drawName(page, id, [tag, ...listDecision(page, view)].join(page.style.hasColor ? " " : ", "))
}

function drawPictureStep(
  page: Page,
  view: ReviewView,
  step: PictureStep,
  terminal: Terminal,
  { isLow, below }: { isLow: boolean; below: number }
): void {
  const { style } = page
  const tag = style.tag(STATES[step.state].label, STATES[step.state].tone)

  if (isLow) {
    page.line(
      `${tag}  ${step.share === null ? "" : `${style.bold(formatPercent(step.share))} ${style.text("in ", "dim")}`}${style.text(step.mode, "dim")}`
    )

    const files = listFiles(page, step.files)

    // A note says more than the names of the files.
    if (files.length > 0 && terminal.rows - page.height - below > files.length) {
      page.line()
      files.forEach((line) => page.line(line))
    }

    return
  }

  drawTitle(page, view, step.id, tag)
  page.line(drawModes(page, step))
  page.line()

  const pictures = listPictures(step, view.showsDifference)

  if (!drawPictures(page, step, pictures, terminal, terminal.rows - page.height - below)) {
    drawFacts(page, step, terminal.rows - below)
  }
}

/** Names as many modes as fit on one line, and counts the rest. */
function listModes({ style, width }: Page, modes: readonly string[]): string {
  const describe = (count: number) =>
    count === modes.length
      ? modes.join(", ")
      : `${modes.slice(0, count).join(", ")}${count > 1 ? "," : ""} and ${modes.length - count} more`

  const most = modes.findLastIndex((_mode, index) => measure(describe(index + 1)) <= width) + 1

  return style.text(most === 0 ? plural(modes.length, "mode") : describe(most), "dim")
}

function drawModes({ style, width, size }: Page, { mode, modes }: PictureStep): string {
  const current = style.key(mode)

  const others = style.hasColor ? (other: string) => ` ${style.text(other, "dim")} ` : (other: string) => other
  const all = modes.map((other) => (other === mode ? current : others(other)))

  const line = all.join(" ")

  if (size !== "narrow" && measure(line) <= width) {
    return line
  }

  return modes.length === 1 ? current : `${current} ${style.text(`and ${modes.length - 1} more`, "dim")}`
}

function listPictures(step: PictureStep, showsDifference: boolean): LabelledPicture[] {
  const { before, after, difference } = step

  const second =
    showsDifference && difference ? { label: "Difference", picture: difference } : { label: "After", picture: after }

  return [
    { label: "Before", isMain: after === null, picture: before },
    { ...second, isMain: true }
  ].filter((shown): shown is LabelledPicture => shown.picture !== null)
}

/** Draws the pictures next to each other, or below each other in a narrow window. Returns false without room for them. */
function drawPictures(
  page: Page,
  { areas, state }: PictureStep,
  pictures: readonly LabelledPicture[],
  terminal: Terminal,
  room: number
): boolean {
  if (terminal.pictures === null || pictures.length === 0) {
    return false
  }

  const { style, width } = page
  const { character } = terminal
  const isNarrow = page.size === "narrow"
  const half = Math.floor((width - PICTURE_GAP) / 2)

  const whole = {
    width: Math.max(...pictures.map(({ picture }) => picture.width)),
    height: Math.max(...pictures.map(({ picture }) => picture.height))
  }

  // One picture can use the place of the other, too.
  const fitting = pictures.length > 1 ? half : Math.max(half, Math.ceil(whole.width / character.width))
  const columns = isNarrow ? width : Math.min(width, fitting)
  const lines = isNarrow ? pictures.length : 1
  // Each line of pictures has a label above it, and an empty line before the next one.
  const mostRows = Math.floor((room - lines * 2 + 1) / lines)

  if (mostRows < FEWEST_PICTURE_ROWS) {
    return false
  }

  const place = { width: columns * character.width, height: mostRows * character.height }
  const closeUp = findCloseUp(whole, areas, place)
  // Both pictures have the same part and the same size, so that people can compare them.
  const [left, top, ...size] = closeUp?.part ?? [0, 0, whole.width, whole.height]
  const rows = Math.min(mostRows, countRows({ width: size[0], height: size[1] }, columns, character))
  const isWhole = pictures.length > 1
  const isCut = !isWhole && findShownHeight(whole, place.width, place.height) < whole.height
  const part = describePart(closeUp, areas.length, isCut)
  const hint = part && style.text(part, "dim")

  const placed = pictures.map(({ picture, label, isMain }, index) => ({
    // A new story has only one picture, and its state already says so.
    label: state === "new" && pictures.length === 1 ? "" : style.text(label, isMain ? "strong" : "dim"),
    picture:
      picture.width === size[0] && picture.height === size[1] ? picture : cropPicture(picture, [left, top, ...size]),
    column: isNarrow ? 0 : index * (columns + PICTURE_GAP),
    columns,
    rows,
    hasBorder: true,
    isWhole
  }))

  if (!isNarrow) {
    const [first, second] = placed

    const label = second
      ? `${first!.label}${" ".repeat(second.column - measure(first!.label))}${second.label}`
      : first!.label

    if (label !== "" || hint !== "") {
      page.line(label, hint)
    }

    page.pictures(placed)

    return true
  }

  for (const [index, picture] of placed.entries()) {
    if (index > 0) {
      page.line()
    }

    if (picture.label !== "") {
      page.line(picture.label, index === 0 ? hint : "")
    }

    page.pictures([picture])
  }

  return true
}

/** How many rows a picture needs, when it isn't made larger. */
function countRows(
  picture: { width: number; height: number },
  columns: number,
  character: Terminal["character"]
): number {
  const scale = Math.min(1, (columns * character.width) / picture.width)

  return Math.max(FEWEST_PICTURE_ROWS, Math.ceil((picture.height * scale) / character.height))
}

function describePart(closeUp: CloseUp | null, areas: number, isCut: boolean): string {
  if (closeUp) {
    return closeUp.hasEveryArea ? "Up close" : `Largest of ${areas} areas`
  }

  return isCut ? "Only the top" : ""
}

/** Says in words what the pictures would show, in as many rows as the page can have. */
function drawFacts(page: Page, { areas, files, share, sizeChanged, state }: PictureStep, mostRows: number): void {
  const { style } = page

  if (state === "changed" && share !== null) {
    const [first] = areas
    const where = first && areas.length === 1 ? `one area of ${first[2]} by ${first[3]}` : `${areas.length} areas`
    const place = areas.length === 0 ? "" : `, in ${where}`
    page.sentence(`${style.bold(formatPercent(share))} of the picture changed${place}`)

    if (sizeChanged) {
      page.sentence("The size of the picture changed, too.")
    }
  } else if (state === "new") {
    page.sentence("This story has no approved picture yet.")
  }

  const names = listFiles(page, files)

  if (names.length > 0 && page.height + 3 + names.length <= mostRows) {
    page.line()
    page.line(style.bold("Pictures"))
    page.line(style.text(`${files[0]!.split("/").slice(0, -1).join("/")}/`, "dim"))
    names.forEach((line) => page.line(line))
  }
}

function listFiles({ style, width }: Page, files: readonly string[]): string[] {
  return wrapParts(
    files.map((file) => style.text(file.split("/").at(-1)!, "new")),
    width,
    "   "
  )
}

function drawIssuesStep(
  page: Page,
  view: ReviewView,
  { id, issues, modes, picture }: IssuesStep,
  terminal: Terminal,
  { isLow, below }: { isLow: boolean; below: number }
): IssueScroll {
  const { style } = page

  if (!isLow) {
    drawTitle(page, view, id, style.tag(plural(issues.length, "new issue"), STATES.accessibility.tone))
    page.line(listModes(page, modes))
    page.line()
  }

  const blocks = issues.map((issue) => listIssueLines(page, issue))
  const room = terminal.rows - page.height - below

  if (picture && terminal.pictures !== null && !isLow) {
    const pictureRows = Math.min(MOST_ISSUE_PICTURE_ROWS, room - 1 - countIssueRows(blocks, Math.floor(room / 2)))

    if (pictureRows >= FEWEST_PICTURE_ROWS) {
      drawIssuePicture(page, picture, issues, terminal, pictureRows)
      page.line()
    }
  }

  return drawIssues(page, blocks, view.firstLine, terminal.rows - page.height - below)
}

/** Draws the issues that fit, and offers the arrows to see the others. */
function drawIssues(page: Page, blocks: readonly Line[][], firstLine: number, rows: number): IssueScroll {
  const { style } = page
  const fitsAll = blocks.flat().length + blocks.length - 1 <= rows
  const hasGap = rows > FEW_ISSUE_ROWS

  const { lines, before, after, up, down } = fitsAll
    ? scrollBlocks(blocks, 0, rows)
    : scrollBlocks(blocks, firstLine, rows - (hasGap ? 2 : 1))

  lines.forEach((line) => page.line(...(line ?? [])))

  // Without a whole issue in that direction, there is more of this one.
  const keys = [
    ...(up === null ? [] : [`${style.key(style.symbols.up)} ${before > 0 ? `${before} before` : "Start"}`]),
    ...(down === null ? [] : [`${style.key(style.symbols.down)} ${after > 0 ? `${after} more` : "Rest"}`])
  ]

  if (keys.length > 0) {
    if (hasGap) {
      page.line()
    }

    page.line(keys.join(KEY_GAP))
  }

  return { up, down }
}

/** How many rows the issues get at least: for all that fit into half, or the first one and the line that counts the rest. */
function countIssueRows(blocks: readonly Line[][], half: number): number {
  let rows = -1

  for (const { length } of blocks) {
    if (rows + 1 + length > half) {
      break
    }

    rows += 1 + length
  }

  return Math.max(rows, (blocks[0]?.length ?? 0) + (blocks.length > 1 ? 2 : 0))
}

function drawIssuePicture(
  page: Page,
  picture: Pixels,
  issues: readonly IssueInReview[],
  { character }: Terminal,
  rows: number
): void {
  const place = { width: page.width * character.width, height: rows * character.height }

  const areas = issues.flatMap(({ boxes, impact }) =>
    boxes.map((box) => ({ box, color: IMPACTS[toImpact(impact)].color }))
  )

  const closeUp = findCloseUp(
    picture,
    areas.map(({ box }) => box),
    place
  )

  const [left, top, width, height] = closeUp?.part ?? [0, 0, picture.width, picture.height]
  const scale = Math.min(1, place.width / width, place.height / height)
  const shown = closeUp ? cropPicture(picture, closeUp.part) : picture

  const outlined = outlineAreas(
    shown,
    areas.map(({ box: [x, y, ...size], color }) => ({ box: [x - left, y - top, ...size] as const, color })),
    Math.max(1, Math.round(LINE_WIDTH / scale))
  )

  page.pictures([
    {
      column: 0,
      columns: page.width,
      rows: Math.min(rows, countRows({ width, height }, page.width, character)),
      picture: outlined,
      hasBorder: true,
      isWhole: true
    }
  ])
}

/** What is at the left and at the right end of a line. */
type Line = [left: string, right?: string]

/** Says everything about an issue. Only the code of the element can be cut, because it can be very long. */
function listIssueLines(page: Page, { elements, html, impact, onlyIn, rule, standard, title }: IssueInReview): Line[] {
  const { style, width } = page
  const { label, tone } = IMPACTS[toImpact(impact)]
  const tag = style.tag(label, tone)
  const isNarrow = page.size === "narrow"
  const space = " ".repeat(Math.max(1, IMPACT_COLUMNS - measure(tag)))
  const source = isNarrow ? "" : style.text(standard ? `${rule}, ${standard}` : rule, "dim")
  const indent = isNarrow ? "" : " ".repeat(IMPACT_COLUMNS)
  const [first = "", ...others] = wrap(title, width - IMPACT_COLUMNS - (isNarrow ? 0 : measure(source) + 2))
  const places = onlyIn ? wrap(`Only in ${onlyIn}`, width - indent.length) : []
  const more = elements > 1 ? ` and ${plural(elements - 1, "more element")}` : ""
  const element = cut(html, width - indent.length - measure(more), style.symbols.more)

  return [
    [`${tag}${space}${style.bold(first)}`, source],
    ...others.map((part): Line => [`${" ".repeat(IMPACT_COLUMNS)}${style.bold(part)}`]),
    ...places.map((part): Line => [`${indent}${style.text(part, "dim")}`]),
    // Cutting ends the color, so each part needs its own.
    [`${indent}${style.text(element, "dim")}${more === "" ? "" : style.text(more, "dim")}`]
  ]
}

/** Axe also has minor issues. They look like moderate ones. */
function toImpact(impact: string): Impact {
  return impact === "critical" || impact === "serious" ? impact : "moderate"
}

/** Lists the keys, the most important first. Those that don't fit are behind `?`. */
function drawKeys(page: Page, view: ReviewView, terminal: Terminal): string[] {
  const { style, width } = page
  const draw = ({ name, label }: OfferedKey) => `${style.key(name)} ${label}`
  const fits = (keys: readonly OfferedKey[]) => measure(keys.map(draw).join(KEY_GAP)) <= width

  if (view.offer === "reasons") {
    const reasons = view.reasons.map((label, index) => ({ name: String(index + 1), label }))

    return wrapParts([...reasons, { name: "Esc", label: "Back" }].map(draw), width, KEY_GAP)
  }

  const keys = listKeys(view, terminal, page)

  if (fits(keys)) {
    return [keys.map(draw).join(KEY_GAP)]
  }

  const more = { name: "?", label: "More" }
  const last = keys.findLastIndex((_key, index) => fits([...keys.slice(0, index + 1), more]))
  const [first, rest] = [keys.slice(0, last + 1), keys.slice(last + 1)]

  return view.offer === "more"
    ? wrapParts([...rest, { name: "?", label: "Back to the others" }].map(draw), width, KEY_GAP)
    : [[...first, more].map(draw).join(KEY_GAP)]
}

/** Puts parts next to each other, on as many lines as they need. */
function wrapParts(parts: readonly string[], width: number, gap: string): string[] {
  const lines: string[] = []

  for (const part of parts) {
    const line = lines.at(-1)

    if (line !== undefined && measure(line) + gap.length + measure(part) <= width) {
      lines[lines.length - 1] = `${line}${gap}${part}`
    } else {
      lines.push(part)
    }
  }

  return lines
}

function listKeys({ showsDifference, step }: ReviewView, { pictures, rows }: Terminal, { style }: Page): OfferedKey[] {
  const reject = { name: "R", label: "Reject" }
  const open = { name: "O", label: "Open" }

  const move = [
    { name: style.symbols.back, label: "Back" },
    { name: style.symbols.forward, label: "Next" },
    { name: "Q", label: "Stop" }
  ]

  if (step.kind === "matching") {
    return [{ name: "A", label: "Approve all" }, ...move]
  }

  if (step.kind === "issues") {
    return [{ name: "I", label: "Ignore" }, reject, ...(step.files.length > 0 ? [open] : []), ...move]
  }

  const difference = { name: "D", label: showsDifference ? "After" : "Difference" }

  return [
    { name: "A", label: "Approve" },
    reject,
    ...(step.difference && pictures !== null && rows >= LOW_ROWS ? [difference] : []),
    ...(step.files.length > 0 ? [open] : []),
    ...move
  ]
}
