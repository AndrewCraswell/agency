import { articleError } from "./article.ts"
import { scheduleInstant } from "./clock.ts"
import { isVideoSource } from "./media.ts"
import { channels, type Workspace, type Post, type Organization } from "./model.ts"

export function groupPosts(posts: Post[], keyOf: (post: Post) => string) {
  const groups = new Map<string, Post[]>()

  for (const post of posts) {
    const key = keyOf(post)
    const group = groups.get(key)

    if (group) {
      group.push(post)
    } else {
      groups.set(key, [post])
    }
  }

  return groups
}

export function newWorkspace(name: string): Workspace {
  return {
    id: crypto.randomUUID(),
    name,
    goal: 4,
    site: "",
    voice: "",
    hashtags: "",
    location: ""
  }
}

export function createPost(format: Post["format"], workspaceId: string, title = "", body = ""): Post {
  return {
    id: crypto.randomUUID(),
    title,
    body,
    workspaceId,
    format,
    channels: { Article: ["WordPress"], Text: ["LinkedIn", "X"], Social: ["Instagram", "Facebook", "LinkedIn", "X"] }[
      format
    ],
    status: "Draft",
    asset: "",
    alt: "",
    history: [],
    notes: [],
    date: "",
    revision: 1,
    variants: {}
  }
}

export function localDate(date: Date) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0")
  ].join("-")
}

export function plusDays(date: Date, days: number) {
  const next = new Date(date)
  next.setDate(next.getDate() + days)

  return next
}

export function monday(date: Date) {
  return plusDays(date, -((date.getDay() + 6) % 7))
}

export function channelPhotos(post: Post, channel: string) {
  return (
    post.channelMedia?.[channel] ??
    (post.asset
      ? [
          { asset: post.asset, alt: post.alt },
          ...(post.gallery ?? []).map((asset) => ({ asset, alt: post.variants["alt-" + asset] ?? "" }))
        ]
      : [])
  )
}

export function channelPost(post: Post, channel: string): Post {
  const photos = post.channelMedia?.[channel]

  if (!photos) {
    return post
  }

  const [first, ...rest] = photos
  const descriptions = Object.fromEntries(rest.map((image) => ["alt-" + image.asset, image.alt]))

  return {
    ...post,
    video: false,
    asset: first?.asset ?? "",
    alt: first?.alt ?? "",
    gallery: rest.map((image) => image.asset),
    variants: { ...post.variants, ...descriptions }
  }
}

export function commentKey(channel: string) {
  return channel === "Instagram" ? "firstComment" : "firstComment-" + channel
}

const comments = new Set(["Instagram", "Facebook", "LinkedIn", "Threads", "YouTube"])
const places = new Set(["Instagram", "Facebook", "Threads", "TikTok"])
const needsMedia = new Set(["Instagram", "TikTok", "Snapchat", "Pinterest", "YouTube"])

export function supportsComment(channel: string) {
  return comments.has(channel)
}

export function supportsLocation(channel: string) {
  return channel === "Shared" || places.has(channel)
}

export function locationKey(channel: string) {
  if (channel === "Shared") {
    return "location"
  }

  return channel === "Instagram" ? "instagramLocation" : "location-" + channel
}

export function postLocation(post: Post, channel: string, brand?: Workspace) {
  if (!supportsLocation(channel)) {
    return ""
  }

  return post.variants[locationKey(channel)] ?? post.variants.location ?? brand?.location ?? ""
}

export function locationId(post: Post, channel: string) {
  if (channel === "Instagram" && post.variants.type !== "Story") {
    return post.variants.instagramPageId || undefined
  }

  if (channel === "TikTok" && hasVideo(post, channel)) {
    return post.variants.tiktokPlaceId || undefined
  }

  return undefined
}

export function commentSwitch(channel: string) {
  return channel === "Instagram" ? "firstEnabled" : "firstEnabled-" + channel
}

export function firstComment(post: Post, channel: string) {
  if (
    !comments.has(channel) ||
    post.variants[commentSwitch(channel)] === "off" ||
    (channel === "Instagram" && post.variants.type === "Story")
  ) {
    return ""
  }

  return post.variants[commentKey(channel)] ?? ""
}

export function hasVideo(post: Post, channel: string) {
  return !!post.video && post.channelMedia?.[channel] === undefined
}

export function reviewVersion(post: Post, channel: string) {
  return {
    details: {
      date: post.date,
      title: post.title,
      descriptions: hasVideo(post, channel) ? [] : channelPhotos(post, channel).map((image) => image.alt),
      location: postLocation(post, channel) ?? ""
    },
    caption: post.variants[channel] ?? post.body,
    firstComment: firstComment(post, channel),
    media: hasVideo(post, channel)
      ? [videoSource(post) || post.asset]
      : channelPhotos(post, channel).map((image) => image.asset)
  }
}

export function videoSource(post: Post) {
  const src = post.variants.videoSrc

  return post.video && src && isVideoSource(src) ? src : ""
}

export function acceptsTextOnly(channel: string) {
  return !needsMedia.has(channel)
}

const limits = new Map(
  Object.entries({
    Instagram: 2200,
    Facebook: 63206,
    LinkedIn: 3000,
    X: 280,
    Threads: 500,
    YouTube: 5000,
    "Google Business": 1500,
    Bluesky: 300,
    Reddit: 40000,
    Discord: 2000,
    Slack: 40000,
    Pinterest: 800
  })
)

const pictureLimits = new Map(Object.entries({ "Google Business": 1, Bluesky: 4, Snapchat: 1, Pinterest: 1 }))

export function captionLimit(post: Post, channel: string) {
  if (channel === "TikTok") {
    return hasVideo(post, channel) ? 2200 : 4000
  }

  if (channel === "Telegram") {
    return hasVideo(post, channel) || channelPhotos(post, channel).length ? 1024 : 4096
  }

  return limits.get(channel)
}

const graphemes = new Intl.Segmenter("en", { granularity: "grapheme" })

export function characterCount(text: string, channel: string) {
  if (channel === "Bluesky") {
    return Array.from(graphemes.segment(text)).length
  }

  if (channel !== "X") {
    return Array.from(text).length
  }

  // The standard X allowance weights links, emoji clusters and non-Latin scripts differently.
  const copy = text
    .normalize("NFC")
    .replace(/https?:\/\/[^\s<>]*[^\s<>,.!?;:)'"]+/gi, (url) => (URL.canParse(url) ? "x".repeat(23) : url))

  let length = 0

  for (const { segment } of graphemes.segment(copy)) {
    if (/\p{Extended_Pictographic}|\p{Regional_Indicator}|\u20e3/u.test(segment)) {
      length += 2
      continue
    }

    for (const letter of segment) {
      const code = letter.codePointAt(0) ?? 0
      length +=
        code <= 4351 ||
        (code >= 8192 && code <= 8205) ||
        (code >= 8208 && code <= 8223) ||
        (code >= 8242 && code <= 8247)
          ? 1
          : 2
    }
  }

  return length
}

/** The approved and delivered text and media must come from the same channel override. */
export function destinationContent(post: Post, channel: string) {
  const video = hasVideo(post, channel)
  const photos = video ? [] : channelPhotos(post, channel)

  return {
    platform: channel,
    title: post.title,
    format: post.format,
    text: post.variants[channel] ?? post.body,
    media: photos.map((image) => ({
      ...image,
      crop: channel === "Instagram" ? post.instagramCrops?.[image.asset] : undefined
    })),
    video: video ? videoSource(post) : undefined,
    link: post.variants.link,
    type: channel === "Instagram" ? post.variants.type : undefined,
    firstComment: firstComment(post, channel),
    location: postLocation(post, channel),
    locationId: locationId(post, channel),
    locationAccountId: channel === "TikTok" && locationId(post, channel) ? post.variants.tiktokAccountId : undefined,
    article: post.format === "Article" ? post.variants : undefined
  }
}

export function captionMeter(post: Post, tab: string) {
  const shared = tab === "Shared"
  const destinations = shared ? post.channels.filter((c) => post.variants[c] === undefined) : [tab]
  const text = shared ? post.body : (post.variants[tab] ?? post.body)

  return destinations
    .flatMap((channel) => {
      const limit = captionLimit(post, channel)

      return limit ? [{ channel, limit, count: characterCount(text, channel) }] : []
    })
    .sort((a, b) => a.limit - a.count - (b.limit - b.count))[0]
}

export function destinationError(post: Post, channel: string) {
  const caption = post.variants[channel] ?? post.body

  if (!caption.trim()) {
    return "Add text for " + channel + "."
  }

  if (post.format === "Article") {
    return articleError(post, channel)
  }

  if (!channels.includes(channel)) {
    return "Choose a supported social channel for this post."
  }

  const max = captionLimit(post, channel)

  if (max && characterCount(caption, channel) > max) {
    return "Shorten the " + channel + " version to " + max.toLocaleString("en-US") + " characters."
  }

  const video = hasVideo(post, channel)
  const photos = video ? 0 : channelPhotos(post, channel).length
  const type = post.variants.type

  if (channel === "YouTube" && !video) {
    return "Add a video for YouTube or remove it from the destinations."
  }

  if (channel === "Instagram" && type === "Reel" && !video) {
    return "Add a video for the Instagram Reel or choose Post."
  }

  if (video && channel === "Google Business") {
    return "Choose a photo or text only for Google Business."
  }

  if (video && !videoSource(post)) {
    return "Choose an available video for " + channel + "."
  }

  if (!video && !photos && needsMedia.has(channel)) {
    return "Add media for " + channel + " or remove it from the destinations."
  }

  if (channel === "Instagram" && type === "Story" && photos > 1) {
    return "Choose one photo or video for the Instagram Story."
  }

  const photoLimit = pictureLimits.get(channel)

  if (photoLimit && photos > photoLimit) {
    return "Choose up to " + photoLimit + (photoLimit === 1 ? " photo" : " photos") + " for " + channel + "."
  }

  if ((channel === "YouTube" || channel === "Pinterest") && Array.from(post.title).length > 100) {
    return "Shorten the title to 100 characters for " + channel + "."
  }

  if (channel === "TikTok" && !video && Array.from(post.title).length > 90) {
    return "Shorten the TikTok photo title to 90 characters."
  }

  const place = locationId(post, channel)

  if (place && channel === "Instagram" && !/^\d{1,32}$/.test(place)) {
    return "Enter the numeric Facebook Page ID for the Instagram location."
  }

  if (place && !post.variants[locationKey(channel)]?.trim()) {
    return "Choose a location for " + channel + " or remove its location tag."
  }

  if (
    place &&
    channel === "TikTok" &&
    post.accountIds?.length &&
    !post.accountIds.includes(post.variants.tiktokAccountId)
  ) {
    return "Search for the location again with the selected TikTok account."
  }

  if (
    channel === "Google Business" &&
    post.variants.link &&
    (!/^https:\/\//i.test(post.variants.link) || !URL.canParse(post.variants.link))
  ) {
    return "Use an HTTPS link for Google Business."
  }

  if (channel === "LinkedIn") {
    const mentions = (caption + "\n" + firstComment(post, channel)).match(
      /@\[https?:\/\/(?:www\.)?linkedin\.com\/(?:company|in)\/[^\]\s]+\]/gi
    )

    if (mentions && mentions.length > 10) {
      return "Use up to 10 LinkedIn profile or company links across the post and first comment."
    }
  }

  const commentLimit = channel === "Threads" ? 500 : undefined

  if (commentLimit && Array.from(firstComment(post, channel)).length > commentLimit) {
    return "Shorten the first Threads comment to 500 characters."
  }

  if (channel === "YouTube" && Array.from(firstComment(post, channel)).length > 10000) {
    return "Shorten the first YouTube comment to 10,000 characters."
  }

  return ""
}

export function updatePost(w: Organization, p: Post) {
  const posts = w.posts
  const i = posts.findIndex((v) => v.id === p.id)
  const old = posts[i]

  if (!old) {
    posts.unshift(p)

    return p
  }

  const changed =
    old.body !== p.body ||
    old.title !== p.title ||
    old.asset !== p.asset ||
    old.video !== p.video ||
    JSON.stringify(old.channelMedia) !== JSON.stringify(p.channelMedia) ||
    JSON.stringify(old.instagramCrops) !== JSON.stringify(p.instagramCrops) ||
    JSON.stringify(old.gallery) !== JSON.stringify(p.gallery) ||
    old.alt !== p.alt ||
    old.workspaceId !== p.workspaceId ||
    JSON.stringify(old.channels) !== JSON.stringify(p.channels) ||
    Object.keys(old.variants).length !== Object.keys(p.variants).length ||
    Object.entries(p.variants).some(([channel, text]) => old.variants[channel] !== text)

  if (changed) {
    posts[i] = { ...p, history: [old.body, ...old.history].slice(0, 15), revision: old.revision + 1 }
  } else {
    posts[i] = { ...p, revision: old.revision, history: old.history }
  }

  return posts[i]
}

export function validSchedule(date: string, now: number, zone?: string) {
  const instant = zone ? scheduleInstant(date, zone) : Date.parse(date)

  return instant !== undefined && Number.isFinite(instant) && instant > now
}

export function draftError(p: Post) {
  return !p.title.trim() || !p.body.trim() ? "Add a title and some text." : ""
}

export function reviewError(p: Post) {
  if (!p.channels.length) {
    return "Choose at least one destination."
  }

  const error = draftError(p)

  if (error) {
    return error
  }

  for (const channel of p.channels) {
    const issue = destinationError(p, channel)

    if (issue) {
      return issue
    }
  }

  return ""
}

export function canTransition(post: Post, from: "Draft" | "In review") {
  return post.status === from && !reviewError(post)
}

export function moveReviewedPosts(posts: Post[], ids: string[], from: "Draft" | "In review") {
  const selected = posts.filter((p) => ids.includes(p.id))

  if (!ids.length || selected.length !== ids.length || selected.some((p) => !canTransition(p, from))) {
    return false
  }

  for (const post of selected) {
    post.status = from === "Draft" ? "In review" : "Approved"
  }

  return true
}

export function busiestSlot(posts: Post[]) {
  const slots = new Map<string, Post[]>()

  for (const p of posts) {
    if (!p.date) {
      continue
    }

    const group = slots.get(p.date) ?? []
    group.push(p)
    slots.set(p.date, group)
  }

  return [...slots.values()].sort((a, b) => b.length - a.length)[0]?.[0]
}
