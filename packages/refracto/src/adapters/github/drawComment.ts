import type { CommentImage, CommentStory, PicturedStory, ReviewComment } from "../../contracts/pullRequests.ts"
import { plural } from "../../plural.ts"
import {
  BUTTON_SHARE,
  CARD_HEIGHT,
  describeCard,
  describeCardButton,
  describeCommentCard,
  hasButton,
  shareOfCard,
  STORYBOOK_SHARE
} from "../commentCard.ts"

/** Draws a comment with the HTML that GitHub allows. */
export function drawComment(content: ReviewComment): string {
  const { pictured, listed, note } = content
  const image = drawImages(content.dashboardUrl)

  return [
    drawCard(content),
    ...(pictured.length > 0 ? [showPictures(pictured, image)] : []),
    ...(listed.length > 0 ? [listStories(content, image)] : []),
    ...(note === null ? [] : [note])
  ].join("\n\n")
}

const percent = (share: number) => `${Math.round(share * 100)}%`

/** Images that touch, so that they look like one card. Only its buttons are links, or all of it when it has none. */
function drawCard({ dashboardUrl, state, title, commit, stories, link, storybookUrl }: ReviewComment): string {
  const hasStorybook = storybookUrl !== null
  const card = { state, commit, stories, hasStorybook }

  const show = (source: string, share: number, label: string) =>
    `<img src="${dashboardUrl}${source}" width="${percent(share)}" height="${CARD_HEIGHT}" align="top" alt="${label}">`

  const showLink = (url: string, source: string, share: number, label: string) =>
    `<a href="${url}">${show(source, share, label)}</a>`

  const words = `Refracto: ${title}. ${describeCard(card)}.`
  const share = shareOfCard(hasStorybook)

  // GitHub makes every other image a link to itself.
  const main = hasButton(state)
    ? `<picture>${show(describeCommentCard(card), share - BUTTON_SHARE, words)}</picture>${showLink(link.url, describeCardButton({ state, hasStorybook }), BUTTON_SHARE, link.label)}`
    : showLink(link.url, describeCommentCard(card), share, `${words} ${link.label}.`)

  const storybook = state === "review" ? "card-storybook-review" : "card-storybook"

  return hasStorybook
    ? `${main}${showLink(storybookUrl, `/comment/${storybook}.svg`, STORYBOOK_SHARE, "Open Storybook")}`
    : main
}

type DrawImage = ReturnType<typeof drawImages>

/** The dashboard shows these images to everyone, because GitHub has no sign-in there. */
function drawImages(dashboardUrl: string) {
  return ({ name, label }: CommentImage): string =>
    `<img src="${dashboardUrl}/comment/${name}.svg" height="20" align="right" alt="${label}">`
}

/** GitHub gives every second row a darker background, which here is the one with the story's name. */
function showPictures(stories: readonly PicturedStory[], image: DrawImage): string {
  const rows = stories.flatMap((story) => {
    const { url, before, after } = story

    const show = (source: string, label: string) =>
      `<a href="${url}"><img src="${source}" width="400" alt="${label}"></a>`

    return [
      drawStory(story, image),
      before === null
        ? `<tr><td colspan="2" align="center">${show(after, "The story")}</td></tr>`
        : `<tr><td width="50%" align="center">${show(before, "Before")}</td><td width="50%" align="center">${show(after, "After")}</td></tr>`
    ]
  })

  const header = stories.some(({ before }) => before !== null)
    ? '<tr><th align="left">Before</th><th align="left">After</th></tr>'
    : '<tr><th align="left" colspan="2">Story</th></tr>'

  return ["<table>", header, ...rows, "</table>"].join("\n")
}

function listStories({ pictured, listed, more, canFoldList }: ReviewComment, image: DrawImage): string {
  const table = [
    "<table>",
    ...listed.map((story) => drawStory(story, image)),
    ...(more ? [`<tr><td colspan="2"><a href="${more.url}">${more.count} more</a></td></tr>`] : []),
    "</table>"
  ].join("\n")

  if (pictured.length === 0) {
    return table
  }

  const count = plural(listed.length + (more?.count ?? 0), "more story", "more stories")

  return `<details${canFoldList ? "" : " open"}><summary>${count}</summary><br>\n\n${table}\n\n</details>`
}

/** A row with the story's name, then how much it changed, and its tags on the right, where they line up. */
function drawStory({ component, name, url, tags, difference }: CommentStory, image: DrawImage): string {
  // The first image is the furthest to the right.
  const drawn = tags.map(image).join("")

  return `<tr><td>${toText(component)} <a href="${url}"><b>${toText(name)}</b></a></td><td>${drawn}${difference ?? ""}</td></tr>`
}

/** As character codes, nothing in a name turns into a link, formatting, or a mention. */
function toText(name: string): string {
  return Array.from(new Intl.Segmenter().segment(name), ({ segment }) =>
    /[\p{L}\p{N} ]/u.test(segment) ? segment : `&#${segment.codePointAt(0)};`
  ).join("")
}
