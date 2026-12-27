import { Buffer } from "node:buffer"
import type { ReviewComment } from "../contracts/pullRequests.ts"
import { plural } from "../plural.ts"

/** Where the dashboard shows the cards at the top of Refracto's comments. */
export const COMMENT_CARDS = "/comment/cards/"

export const CARD_HEIGHT = 104

/** How much of the comment's width the button to the Storybook has. */
export const STORYBOOK_SHARE = 0.26

/** How much of it the card's own button has. This is hardly wider than the button, because all of it is a link. */
export const BUTTON_SHARE = 0.2

/** From these widths of the comment on, the card has space for more. */
const MEDIUM = 540
const WIDE = 756

export type CardState = ReviewComment["state"]

/** Says how a run is going. Images with buttons can follow on its right. */
export interface CommentCard extends Pick<ReviewComment, "commit" | "state" | "stories"> {
  hasStorybook: boolean
}

/** The part of a card with a button. It is an image of its own, because an image can only be a link as a whole. */
export interface CardButton extends Pick<CommentCard, "hasStorybook"> {
  state: ButtonState
}

export type ButtonState = keyof typeof BUTTONS

/** The small pictures on the card of a run that needs no review. */
export type CardSample = (typeof SHEETS)[number]["name"]

const TITLES = {
  capturing: ["Taking", "pictures"],
  passed: ["Nothing", "to review"],
  stopped: ["This run", "didn’t finish"]
} as const

/** What a click on the card or its button does. */
export const CARD_ACTIONS: Readonly<Record<CardState, string>> = {
  capturing: "Open the run",
  passed: "Open the run",
  review: "Open the review",
  stopped: "Open the log"
}

/** The buttons of the cards that have one, with a shorter label for where there is less space. */
const BUTTONS = {
  review: { width: 134, short: "Review" },
  stopped: { width: 116, short: "Log" }
} as const

/** The middle one is last, so that it is on top. */
const SHEETS = [
  { name: "card", width: 96, height: 68, x: -66, y: 56, turn: -7 },
  { name: "dropdown", width: 96, height: 72, x: 66, y: 56, turn: 7 },
  { name: "tabs", width: 100, height: 84, x: 0, y: 53, turn: 0 }
] as const

const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI','Noto Sans',Helvetica,Arial,sans-serif"

const LOGO = `<svg width="36" height="36" viewBox="1 1 24 24"><rect x="2" y="2" width="15" height="15" rx="4" fill="url(#blue)" /><rect x="9" y="9" width="15" height="15" rx="4" fill="url(#purple)" /><path d="M9 13a4 4 0 0 1 4-4h4v4a4 4 0 0 1-4 4H9z" fill="#fff" fill-opacity=".92" /></svg>`

/**
 * Two images often meet in the middle of a pixel, and the page then shows through as a thin line. Each layer covers more of
 * it. The image with the Storybook has the same layers on its left.
 */
const SEAM_LAYERS = 4

const STORYBOOK_SEAM = `<svg x="100%" overflow="visible">${'<rect x="-2" y="2" width="9" height="100" class="seam" />'.repeat(SEAM_LAYERS)}</svg>`

/** Is below the card's own colors, because layers with a gradient would leave the line. So would anything white there. */
const BUTTON_SEAM = '<rect y="2" width="9" height="100" class="button-seam" />'.repeat(SEAM_LAYERS)

const GRADIENTS = `
    <linearGradient id="blue" x2="1" y2="1"><stop stop-color="#2899f5" /><stop offset="1" stop-color="#0f6cbd" /></linearGradient>
    <linearGradient id="purple" x2="1" y2="1"><stop stop-color="#8a6fe8" /><stop offset="1" stop-color="#c239b3" /></linearGradient>
    <linearGradient id="soft"><stop class="start" stop-color="#a9d3f2" stop-opacity=".5" /><stop class="middle" offset=".6" stop-color="#d2ccf8" stop-opacity=".5" /><stop class="end" offset=".92" stop-color="#eca5d1" stop-opacity=".4" /></linearGradient>
    <linearGradient id="strong"><stop stop-color="#0a4a82" /><stop offset=".38" stop-color="#0f6cbd" /><stop offset=".72" stop-color="#4f52b2" /><stop offset=".92" stop-color="#7a3f9e" /></linearGradient>
    <filter id="lift" x="-20%" y="-20%" width="140%" height="150%"><feDropShadow dy="3" stdDeviation="4" flood-color="#1b2a4a" flood-opacity=".2" /></filter>`

const BADGES = {
  capturing: `<circle r="13" class="ring" /><circle r="8.5" class="track" /><path d="M0-8.5A8.5 8.5 0 0 1 8.5 0" class="spinner" />`,
  passed: `<circle r="13" class="ring" /><circle r="10" class="good" /><path d="m-4.4.3 3 3 5.8-6.2" class="mark" />`,
  review: "",
  stopped: `<circle r="13" class="ring" /><circle r="10" class="bad" /><path d="m-3.4-3.4 6.8 6.8m0-6.8-6.8 6.8" class="mark" />`
}

/** The card's words, which are also what someone hears or reads where the image doesn't load. */
export function nameCard({ state, stories }: Pick<CommentCard, "state" | "stories">): string {
  return state === "review"
    ? `${(stories?.toReview ?? 0).toLocaleString("en-US")} of ${countStories(stories?.total ?? 0)} to review`
    : TITLES[state].join(" ")
}

export function describeCard({ state, commit, stories }: Pick<CommentCard, "commit" | "state" | "stories">): string {
  return state === "passed" && stories ? `Checked ${countStories(stories.total)} at ${commit}` : `Commit ${commit}`
}

const countStories = (count: number) => plural(count, "story", "stories")

/** The dashboard can draw the card from its address alone. */
export function describeCommentCard({ state, commit, stories, hasStorybook }: CommentCard): string {
  const counts = stories ? `-${stories.toReview}-${stories.total}` : ""

  return `${COMMENT_CARDS}${commit}/${state}${counts}${hasStorybook ? "-storybook" : ""}.svg`
}

/** Reads the address again. Returns null when it isn't one. Nobody can add words of their own, because it has none. */
export function parseCommentCard({ pathname }: URL): CommentCard | null {
  const [, commit, state, toReview, total, storybook] =
    /^\/comment\/cards\/([\da-f]{7})\/([a-z]+)(?:-(\d{1,6})-(\d{1,6}))?(-storybook)?\.svg$/.exec(pathname) ?? []

  if (commit === undefined || !isState(state)) {
    return null
  }

  const stories = total === undefined ? null : { toReview: Number(toReview), total: Number(total) }

  return { state, commit, stories, hasStorybook: storybook !== undefined }
}

function isState(name: string | undefined): name is CardState {
  return name !== undefined && Object.hasOwn(CARD_ACTIONS, name)
}

/** The other cards have none, so all of them is one link. */
export function hasButton(state: CardState): state is ButtonState {
  return Object.hasOwn(BUTTONS, state)
}

export function describeCardButton({ state, hasStorybook }: CardButton): string {
  return `${COMMENT_CARDS}${state}-button${hasStorybook ? "-storybook" : ""}.svg`
}

export function parseCardButton({ pathname }: URL): CardButton | null {
  const [, state, storybook] = /^\/comment\/cards\/([a-z]+)-button(-storybook)?\.svg$/.exec(pathname) ?? []

  return isState(state) && hasButton(state) ? { state, hasStorybook: storybook !== undefined } : null
}

/**
 * Draws the card in the size that its image has, so that its words keep their size and only the space between them
 * changes. A narrow one drops what doesn't fit. `readSample` returns one of the small pictures as a PNG.
 */
export async function drawCommentCard(
  card: CommentCard,
  readSample: (name: CardSample) => Promise<Uint8Array>
): Promise<string> {
  const { state, hasStorybook } = card
  const isReview = state === "review"
  const [first, second] = isReview ? [countStories(card.stories?.toReview ?? 0), "to review"] : TITLES[state]
  const left = isReview ? 80 : 74

  const words = `
  <g class="logo" transform="translate(24 34)">
    ${isReview ? '<rect x="-4" y="-4" width="44" height="44" rx="11" fill="#fff" />' : ""}${LOGO}
    <g class="${hasButton(state) ? "" : "narrow"}" transform="translate(34 33) scale(.72)">${BADGES[state]}</g>
  </g>
  <text x="${left}" y="48" class="title wide">${nameCard(card)}</text>
  <text x="${left}" y="48" class="title medium">${first} ${second}</text>
  <text x="${left}" y="70" class="detail">${describeCard(card)}</text>
  <text class="title narrow"><tspan x="64" y="48">${first}</tspan><tspan x="64" y="68">${second}</tspan></text>`

  const whole = shareOfCard(hasStorybook)

  if (hasButton(state)) {
    return drawPart(card, { start: 0, end: whole - BUTTON_SHARE }, words)
  }

  const seam = hasStorybook ? STORYBOOK_SEAM : ""

  return drawPart(card, { start: 0, end: whole }, `${seam}${await drawFan(state, readSample)}${words}`)
}

/** Draws the right end of a card, which goes on where the image with its words stops. */
export function drawCardButton({ state, hasStorybook }: CardButton): string {
  const { width, short } = BUTTONS[state]
  const end = shareOfCard(hasStorybook)

  const draw = (space: string, text: string, size: number) =>
    `<g class="${space}" transform="translate(${-size / 2} 34)"><rect width="${size}" height="36" rx="6" fill="#fff" filter="url(#lift)" /><text x="${size / 2}" y="23" text-anchor="middle" class="action">${text}</text></g>`

  const buttons = [draw("wide", CARD_ACTIONS[state], width), draw("medium", short, 80), draw("narrow", short, 56)].join(
    ""
  )

  const seam = hasStorybook ? STORYBOOK_SEAM : ""

  return drawPart(
    { state, hasStorybook },
    { start: end - BUTTON_SHARE, end },
    `${seam}<svg x="50%" overflow="visible">${buttons}</svg>`
  )
}

/** How much of the comment's width the card has, with its own button and without the one to the Storybook. */
export function shareOfCard(hasStorybook: boolean): number {
  return hasStorybook ? 1 - STORYBOOK_SHARE : 1
}

/** Where an image begins and ends in the comment, from 0 to 1. */
interface Part {
  start: number
  end: number
}

/** Every part has the background of the whole card, moved to its place, so that the colors go on in the next one. */
function drawPart(card: Pick<CommentCard, "hasStorybook" | "state">, part: Part, content: string): string {
  const share = part.end - part.start
  const inPart = (length: number) => `${Number(((length / share) * 100).toFixed(3))}%`

  return `<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%">
  <style>${styleCard(card, part)}</style>
  <defs>${GRADIENTS}
    <radialGradient id="light" cx=".12" cy="0" r=".7"><stop stop-color="#fff" stop-opacity="${card.state === "review" ? ".14" : ".75"}" /><stop offset="1" stop-color="#fff" stop-opacity="0" /></radialGradient>
  </defs>
  ${hasButton(card.state) ? BUTTON_SEAM : ""}
  <svg x="${inPart(-part.start)}" width="${inPart(shareOfCard(card.hasStorybook))}" overflow="visible">
    ${card.state === "review" ? "" : '<rect x=".5" y=".5" height="103" rx="12" class="base" />'}
    <rect x=".5" y=".5" height="103" rx="12" class="surface" />
    <rect x=".5" y=".5" height="103" rx="12" class="light" />
  </svg>
  ${content}
</svg>
`
}

/** With a Storybook, the right side goes on in the next image, so its corners are outside this one. */
function styleCard({ state, hasStorybook }: Pick<CommentCard, "hasStorybook" | "state">, { start, end }: Part): string {
  const isReview = state === "review"
  // An image only knows its own width. All parts of all cards in comments of one width have to change together.
  const below = (width: number) => `(max-width: ${Math.ceil(width * (end - start)) - 1}px)`

  return `
    text { font-family: ${FONT} }
    .base, .surface, .light { width: calc(100% ${hasStorybook ? "+ 20px" : "- 1px"}) }
    .base { fill: #fff }
    .surface { fill: url(#${isReview ? "strong" : "soft"}); stroke: ${isReview ? "none" : "#00000014"} }
    .light { fill: url(#light) }
    .seam { fill: ${isReview ? "#7a3f9e" : "#f7dbed"} }
    .button-seam { x: ${start > 0 ? "-7px" : "calc(100% - 2px)"}; fill: ${isReview ? "#5650b0" : "#edddf3"} }
    .title { font-size: 20px; font-weight: 600; fill: ${isReview ? "#fff" : "#1f2328"} }
    .detail { font-size: 13px; fill: ${isReview ? "#ffffffd9" : "#424242"} }
    .action { font-size: 14px; font-weight: 600; fill: #0f5ea8 }
    .ring { fill: #fff }
    .good { fill: #0e700e }
    .bad { fill: #b10e1c }
    .mark { fill: none; stroke: #fff; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round }
    .track { fill: none; stroke: #0f6cbd33; stroke-width: 3 }
    .spinner { fill: none; stroke: #0f6cbd; stroke-width: 3; stroke-linecap: round; animation: spin 1.1s linear infinite }
    .blank { fill: #dfe3ec; animation: fade 1.8s ease-in-out infinite alternate }
    .medium, .narrow { display: none }
    @keyframes spin { to { transform: rotate(360deg) } }
    @keyframes fade { to { opacity: .55 } }
    @media ${below(WIDE)} {
      .title { font-size: 16px }
      .detail { font-size: 12px }
      .wide, .side { display: none }
      .medium { display: block }
      .fan { transform: translate(-70px, 0) }
    }
    @media ${below(MEDIUM)} {
      .title { font-size: 15px }
      .action { font-size: 12px }
      .medium, .detail, .fan { display: none }
      .narrow { display: block }
      .logo { transform: translate(16px, 34px) }
    }
    @media (prefers-color-scheme: dark) {
      .base { fill: #1f1f1f }
      .light { opacity: .12 }
      ${isReview ? "" : ".surface { stroke: #ffffff1f } .seam { fill: #3d132d } .button-seam { fill: #351a3d } .title { fill: #fff } .detail { fill: #d6d6d6 }"}
      .start { stop-color: #004377 }
      .middle { stop-color: #3f3682 }
      .end { stop-color: #6b0043 }
      .ring { fill: #292929 }
      .good { fill: #54b054 }
      .bad { fill: #dc626d }
      .mark { stroke: #1f1f1f }
      .track { stroke: #479ef533 }
      .spinner { stroke: #479ef5 }
    }
    @media (prefers-reduced-motion: reduce) { .spinner, .blank { animation: none } }
  `
}

/** Pictures as on the dashboard's page of a run without changes. They are empty while the real ones are being taken. */
async function drawFan(
  state: "capturing" | "passed",
  readSample: (name: CardSample) => Promise<Uint8Array>
): Promise<string> {
  const sheets = await Promise.all(
    SHEETS.map(async ({ name, width, height, x, y, turn }) => {
      const size = `width="${width}" height="${height}"`

      const content =
        state === "passed"
          ? `<image ${size} clip-path="url(#${name})" href="data:image/png;base64,${Buffer.from(await readSample(name)).toString("base64")}" />`
          : drawBlank(width, height)

      return `<g class="${x === 0 ? "" : "side"}" transform="translate(${x} ${y}) rotate(${turn}) translate(${-width / 2} ${-height / 2})" filter="url(#lift)">
        <clipPath id="${name}"><rect ${size} rx="5" /></clipPath>
        <rect ${size} rx="5" fill="#fff" />${content}
      </g>`
    })
  )

  return `<svg x="100%" overflow="visible"><g class="fan" transform="translate(-132 0)">
      ${sheets.join("\n      ")}
      <g transform="translate(0 86)">${BADGES[state]}</g>
    </g></svg>`
}

function drawBlank(width: number, height: number): string {
  return `<g class="blank"><rect x="8" y="9" width="${width / 2}" height="7" rx="3.5" /><rect x="8" y="23" width="${width - 16}" height="${height - 46}" rx="4" /><rect x="8" y="${height - 16}" width="${width / 3}" height="7" rx="3.5" /></g>`
}
