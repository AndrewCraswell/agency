import type { Box } from "@better-apps/refracto/contracts/runRecord"
import { plural } from "@better-apps/refracto/plural"
import { cropPicture, findCloseUp, findLineWidth, outlineAreas } from "../terminal/cropPicture.ts"
import { countPictureRows, type Pixels } from "../terminal/scalePicture.ts"
import type { Terminal } from "../terminal/terminal.ts"
import { cut, measure, wrap, type Page } from "./page.ts"
import type { Tone } from "./style.ts"

/** An accessibility issue of a story. */
export interface IssueOnScreen {
  title: string
  rule: string
  /** Such as "1.4.3 AA". */
  standard: string | null
  impact: string
  /** The first element that breaks the rule. */
  html: string
  elements: number
  /** Where they are in the picture that people see. */
  boxes: readonly Box[]
  /** The modes that have it, or null when it is in that picture. */
  onlyIn: string | null
}

type Impact = "critical" | "moderate" | "serious"

export const IMPACTS: Readonly<Record<Impact, { label: string; tone: Tone; color: [number, number, number] }>> = {
  critical: { label: "Critical", tone: "failed", color: [226, 44, 70] },
  serious: { label: "Serious", tone: "changed", color: [214, 140, 0] },
  moderate: { label: "Moderate", tone: "new", color: [17, 140, 220] }
}

/** The columns of the impact, in front of an issue. */
export const IMPACT_COLUMNS = 12

/** What is at the left and at the right end of a line. */
export type IssueLine = [left: string, right?: string]

/** Draws a picture with a line around each element that has an issue. */
export function drawIssuePicture(
  page: Page,
  picture: Pixels,
  issues: readonly IssueOnScreen[],
  terminal: Terminal,
  rows: number
): void {
  const { character } = terminal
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
    findLineWidth(scale, terminal)
  )

  page.pictures([
    {
      column: 0,
      columns: page.width,
      rows: Math.min(rows, countPictureRows({ width, height }, page.width, character)),
      picture: outlined,
      hasBorder: true,
      isWhole: true
    }
  ])
}

/** Says everything about an issue. Only the code of the element can be cut, because it can be very long. */
export function listIssueLines(
  page: Page,
  { elements, html, impact, onlyIn, rule, standard, title }: IssueOnScreen
): IssueLine[] {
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
    ...others.map((part): IssueLine => [`${" ".repeat(IMPACT_COLUMNS)}${style.bold(part)}`]),
    ...places.map((part): IssueLine => [`${indent}${style.text(part, "dim")}`]),
    // Cutting ends the color, so each part needs its own.
    [`${indent}${style.text(element, "dim")}${more === "" ? "" : style.text(more, "dim")}`]
  ]
}

/** Axe also has minor issues. They look like moderate ones. */
export function toImpact(impact: string): Impact {
  return impact === "critical" || impact === "serious" ? impact : "moderate"
}
