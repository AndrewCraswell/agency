import { sites, type Post } from "./model.ts"

type BlockKind = "h2" | "h3" | "p" | "blockquote" | "ol" | "ul"

function blockKind(line: string): BlockKind {
  if (line.startsWith("## ")) {
    return "h2"
  }

  if (line.startsWith("### ")) {
    return "h3"
  }

  if (line.startsWith("> ")) {
    return "blockquote"
  }

  if (line.startsWith("- ")) {
    return "ul"
  }

  if (/^\d+\. /.test(line)) {
    return "ol"
  }

  return "p"
}

/** Editor offsets and the delivered HTML come from the same block structure. */
export function articleBlocks(source: string) {
  const blocks: { kind: BlockKind; position: number; lines: string[] }[] = []
  let separate = true

  for (const line of source.matchAll(/[^\r\n]*(?:\r\n?|\n|$)/g)) {
    const text = line[0].trimEnd()

    if (!text) {
      separate = true
      continue
    }

    const kind = blockKind(text)
    const last = blocks.at(-1)
    const content = text.replace(/^(?:#{2,3}|>|-|\d+\.) /, "")

    if (!separate && last?.kind === kind && kind !== "h2" && kind !== "h3") {
      last.lines.push(content)
    } else {
      blocks.push({ kind, position: line.index, lines: [content] })
    }

    separate = false
  }

  return blocks
}

export function inlineParts(line: string) {
  const tokens = /(\[[^\]\n[]+\]\(https?:\/\/[^\s)]+\)|\*{3}[^*\n]+\*{3}|\*{2}[^*\n]+\*{2}|\*[^*\n]+\*|~~[^~\n]+~~)/g

  return line
    .split(tokens)
    .filter(Boolean)
    .map((part) => {
      const link = part.match(/^\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)$/)

      if (link && URL.canParse(link[2])) {
        return { text: link[1], href: new URL(link[2]).href }
      }

      const marks = part.match(/^(\*{1,3}|~~)(.+)\1$/)

      return marks
        ? {
            text: marks[2],
            bold: marks[1].startsWith("**"),
            italic: marks[1] === "*" || marks[1] === "***",
            deleted: marks[1] === "~~"
          }
        : { text: part }
    })
}

function escape(value: string) {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;")
}

function inlineHtml(line: string) {
  return inlineParts(line)
    .map((part) => {
      let html = escape(part.text)

      if (part.href) {
        return '<a href="' + escape(part.href) + '">' + html + "</a>"
      }

      if (part.italic) {
        html = "<em>" + html + "</em>"
      }

      if (part.bold) {
        html = "<strong>" + html + "</strong>"
      }

      if (part.deleted) {
        html = "<del>" + html + "</del>"
      }

      return html
    })
    .join("")
}

export function articleHtml(source: string) {
  return articleBlocks(source)
    .map(({ kind, lines }) => {
      const body =
        kind === "ol" || kind === "ul"
          ? lines.map((line) => "<li>" + inlineHtml(line) + "</li>").join("")
          : lines.map(inlineHtml).join("<br>")

      return "<" + kind + ">" + body + "</" + kind + ">"
    })
    .join("\n")
}

export function articleExcerpt(post: Post) {
  const opening = articleBlocks(post.body)[0]

  return (
    post.variants.excerpt?.trim() ||
    opening?.lines
      .map((line) =>
        inlineParts(line)
          .map((p) => p.text)
          .join("")
      )
      .join(" ") ||
    ""
  )
}

export function supportsSeo(channel: string) {
  return channel === "Shopify" || channel === "Wix"
}

export function chooseSite(post: Post, site: string): Post {
  const variants = { ...post.variants }

  for (const key of ["blog", "collection", "blogId", "accountId", "authorId", "link"]) {
    delete variants[key]
  }

  if (!supportsSeo(site)) {
    delete variants.seoTitle
    delete variants.seoDescription
  }

  return { ...post, accountIds: undefined, channels: [site], variants }
}

export function articleError(post: Post, channel: string) {
  if (post.channels.length !== 1 || !sites.includes(channel)) {
    return "Choose one blog site for this article."
  }

  if (post.status === "Scheduled" && (!post.variants.blogId || !post.variants.accountId)) {
    return "Choose a connected blog in Article details before scheduling."
  }

  if (post.video || post.gallery?.length || post.channelMedia?.[channel]) {
    return "Choose a single image for the article cover or remove the media."
  }

  const { slug, authorId, tags, excerpt, seoTitle, seoDescription } = post.variants

  if (slug && !/^[\p{L}\p{N}]+(?:[-_][\p{L}\p{N}]+)*$/u.test(slug)) {
    return "Use words or numbers separated by hyphens or underscores in the URL slug."
  }

  if (authorId && channel === "WordPress" && !/^[1-9]\d*$/.test(authorId)) {
    return "Enter a numeric WordPress author ID."
  }

  if (authorId && channel === "Wix" && !/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(authorId)) {
    return "Enter the full Wix member ID, including hyphens."
  }

  if (!supportsSeo(channel) && (seoTitle || seoDescription)) {
    return "Choose Shopify or Wix to include a search title or description."
  }

  const labels =
    tags
      ?.split(",")
      .map((tag) => tag.trim())
      .filter(Boolean) ?? []

  if (channel === "WordPress" && labels.length > 100) {
    return "Choose up to 100 tags for WordPress."
  }

  if (channel === "Wix") {
    if (slug?.length > 100) {
      return "Shorten the Wix URL slug to 100 characters."
    }

    if (excerpt?.length > 500) {
      return "Shorten the Wix excerpt to 500 characters."
    }

    if (labels.length > 30 || labels.some((tag) => tag.length > 100)) {
      return "Use up to 30 Wix tags with at most 100 characters each."
    }
  }

  return ""
}
