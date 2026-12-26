import type { CommentStory, PicturedStory, ReviewComment } from "../../contracts/pullRequests.ts"
import { plural } from "../../plural.ts"

/** Draws a comment with the HTML that GitHub allows. */
export function drawComment(content: ReviewComment): string {
  const { title, isApproved, pictured, listed, buttons, note, commit, link } = content
  const image = drawImages(content.dashboardUrl)
  const footer = [`Commit ${commit}`, ...(link ? [`<a href="${link.url}">${link.label}</a>`] : [])].join(", ")

  return [
    `<h3>${image("logo", "Refracto", 24)} ${title}${isApproved ? ` ${image("approved", "Approved", 20)}` : ""}</h3>`,
    "",
    ...(pictured.length > 0 ? [showPictures(pictured, image), ""] : []),
    ...(listed.length > 0 ? [listStories(content, image), ""] : []),
    ...(buttons.length > 0
      ? [buttons.map(({ name, label, url }) => `<a href="${url}">${image(name, label, 32)}</a>`).join(" "), ""]
      : []),
    ...(note === null ? [] : [note, ""]),
    `<sub>${footer}</sub>`
  ].join("\n")
}

type DrawImage = ReturnType<typeof drawImages>

/** The dashboard shows these images to everyone, because GitHub has no sign-in there. */
function drawImages(dashboardUrl: string) {
  return (name: string, label: string, height: number, align = "absmiddle"): string =>
    `<img src="${dashboardUrl}/comment/${name}.svg" height="${height}" align="${align}" alt="${label}">`
}

/** GitHub gives every second row a darker background, which here is the one with the story's name. */
function showPictures(stories: readonly PicturedStory[], image: DrawImage): string {
  const rows = stories.flatMap((story) => {
    const { url, before, after } = story

    const show = (source: string, label: string) =>
      `<a href="${url}"><img src="${source}" width="360" alt="${label}"></a>`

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
  const drawn = tags.map((tag) => image(tag.name, tag.label, 20, "right")).join("")

  return `<tr><td>${toText(component)} <a href="${url}"><b>${toText(name)}</b></a></td><td>${drawn}${difference ?? ""}</td></tr>`
}

/** As character codes, nothing in a name turns into a link, formatting, or a mention. */
function toText(name: string): string {
  return Array.from(new Intl.Segmenter().segment(name), ({ segment }) =>
    /[\p{L}\p{N} ]/u.test(segment) ? segment : `&#${segment.codePointAt(0)};`
  ).join("")
}
