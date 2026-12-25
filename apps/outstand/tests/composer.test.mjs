import assert from "node:assert/strict"
import { test } from "node:test"
import { composeLookup } from "../src/adapters/server/composeLookup.server.ts"
import { emphasize, numberedList, linkedText, toggleBlock } from "../src/compose/formatting.ts"
import { articleHtml, articleExcerpt, chooseSite } from "../src/domain/article.ts"
import {
  captionLimit,
  characterCount,
  channelPost,
  createPost,
  destinationContent,
  destinationError,
  firstComment,
  postLocation,
  reviewError,
  videoSource
} from "../src/domain/posts.ts"
import { database } from "./database.mjs"

await test("article formatting produces clean HTML and escapes pasted markup", () => {
  const bold = emphasize("beans", "bold", true)
  const combined = emphasize(bold, "italic", true)
  assert.equal(emphasize(combined, "italic", true), bold)
  const list = toggleBlock("First\nSecond", "- ")

  const body = [
    "## Coffee & tea",
    "Fresh " + combined,
    list,
    "1. Rinse\n2. Repeat",
    "> ### <script>",
    "[brew](https://example.test/?a=1&b=2)"
  ].join("\n\n")

  assert.equal(
    articleHtml(body),
    [
      "<h2>Coffee &amp; tea</h2>",
      "<p>Fresh <strong><em>beans</em></strong></p>",
      "<ul><li>First</li><li>Second</li></ul>",
      "<ol><li>Rinse</li><li>Repeat</li></ol>",
      "<blockquote>### &lt;script&gt;</blockquote>",
      '<p><a href="https://example.test/?a=1&amp;b=2">brew</a></p>'
    ].join("\n")
  )
  assert.equal(articleHtml("[open](javascript:alert(1))"), "<p>[open](javascript:alert(1))</p>")
  assert.equal(articleExcerpt(createPost("Article", "one", "Test", "**Fresh** tea\n\nMore")), "Fresh tea")
})

await test("switching blogs preserves editorial metadata and drops incompatible settings and account IDs", () => {
  const post = createPost("Article", "a", "About us", "Our story")
  post.channels = ["Shopify"]
  post.variants = {
    category: "Updates",
    seoTitle: "News",
    excerpt: "This week",
    accountId: "A",
    blogId: "B",
    slug: "our-story",
    blog: "Latest",
    authorId: "wrong",
    link: "https://example.test/post"
  }
  const switched = chooseSite(post, "WordPress")
  assert.deepEqual(switched.variants, { category: "Updates", excerpt: "This week", slug: "our-story" })
  assert.equal(articleExcerpt(switched), "This week")
  assert.equal(reviewError(switched), "")
  switched.status = "Scheduled"
  assert.match(reviewError(switched), /connected blog/)
  switched.variants = { ...switched.variants, authorId: "Jane", accountId: "wp", blogId: "1" }
  assert.match(reviewError(switched), /author ID/)
  switched.variants.authorId = "32"
  assert.equal(reviewError(switched), "")
  const wix = chooseSite(switched, "Wix")
  wix.status = "Draft"
  wix.variants.excerpt = "x".repeat(501)
  assert.match(reviewError(wix), /500/)
})

await test("place tags follow the account, format and active channel", () => {
  const p = createPost("Social", "a", "Today", "New hours")
  p.channels = ["Instagram", "TikTok"]
  p.variants = {
    instagramPageId: "123",
    instagramLocation: "Main",
    "location-TikTok": "Broadway",
    tiktokPlaceId: "b",
    tiktokAccountId: "tt"
  }
  assert.equal(destinationContent(p, "Instagram").locationId, "123")
  assert.equal(destinationContent(p, "TikTok").locationId, undefined)
  p.variants.type = "Story"
  assert.equal(destinationContent(p, "Instagram").locationId, undefined)
  p.video = true
  p.variants.videoSrc = "/art/behind-the-bar.webm"
  assert.equal(destinationContent(p, "TikTok").locationId, "b")
  assert.equal(destinationContent(p, "TikTok").locationAccountId, "tt")
  p.accountIds = ["changed"]
  assert.match(reviewError(p), /selected TikTok account/)
})

await test("composer lookups bind the platform and workspace to the saved account", async () => {
  const { db } = database()
  const env = { DB: db, simulation: true, ZERNIO_API_KEY: "simulation" }
  const workspaceId = "w"

  const visible = {
    accounts: [
      { workspaceId, id: "site", state: "Connected", platform: "WordPress" },
      { workspaceId, id: "music", state: "Connected", platform: "TikTok" },
      { workspaceId, id: "other", state: "Parked", platform: "TikTok" }
    ]
  }

  function request(command) {
    const req = new Request("http://localhost/api/compose", {
      method: "POST",
      body: JSON.stringify({ workspaceId, ...command })
    })

    return composeLookup(req, env, visible)
  }

  const places = { kind: "places", query: "Mill & Co", accountId: "music" }
  assert.equal((await (await request(places)).json()).places[0].name, "Mill & Co")
  assert.equal((await request({ ...places, accountId: "site" })).status, 403)
  assert.equal((await request({ ...places, accountId: "other" })).status, 403)
  assert.equal((await request({ ...places, workspaceId: "elsewhere" })).status, 403)
  assert.equal((await request({ ...places, query: " " })).status, 400)
  const blogs = await request({ kind: "blogs", accountId: "site" })
  assert.equal((await blogs.json()).blogs[0].accountId, "site")
})

await test("channel checks catch multi-image Pins, long photo titles and invalid Google Business links", () => {
  const p = createPost("Social", "a", "One", "Two")
  p.asset = "cover"
  p.gallery = ["extra"]
  assert.match(destinationError(p, "Pinterest"), /1 photo/)
  p.title = "x".repeat(91)
  assert.match(destinationError(p, "TikTok"), /90/)
  p.gallery = []
  p.variants.link = "http://example.test/"
  assert.match(destinationError(p, "Google Business"), /HTTPS/)
})

await test("editor formatting composes and reverses without dropping selections", () => {
  const original = "Hi there ☕"
  const bold = emphasize(original, "bold", false)
  const both = emphasize(bold, "italic", false)
  assert.notEqual(both, bold)
  assert.equal(emphasize(emphasize(both, "bold", false), "italic", false), original)
  assert.equal(emphasize("word", "bold", true), "**word**")
  assert.equal(numberedList("One\nTwo"), "1. One\n2. Two")
  assert.equal(numberedList("1. One\n2. Two"), "One\nTwo")
  assert.equal(linkedText("Our story", "https://example.test/coffee", true), "[Our story](https://example.test/coffee)")
  assert.equal(linkedText("Our story", "https://example.test", false), "Our story https://example.test")
})

await test("caption counters and review gates use each destination's actual text", () => {
  const p = createPost("Social", "a", "Title", "Body")
  p.asset = "photo"
  p.variants.X = "a".repeat(257) + "https://example.test/long/path/to/the/offer"
  assert.equal(reviewError(p), "")
  p.variants.X += "!"
  assert.match(reviewError(p), /280/)
  assert.equal(characterCount("🌱👨‍👩‍👧‍👦花", "X"), 6)
  assert.equal(characterCount("👨‍👩‍👧‍👦", "Bluesky"), 1)
  p.variants.X = "Shorter"
  p.variants.Instagram = "a".repeat(2201)
  assert.match(reviewError(p), /2,200/)
  assert.equal(destinationError(p, "Facebook"), "")
  p.variants.Instagram = "Hi"
  p.variants.LinkedIn = "x".repeat(3001)
  assert.match(reviewError(p), /3,000/)
})

await test("Google Business and Instagram resolve a shared carousel independently", () => {
  const p = createPost("Social", "a", "Title", "Description")
  p.channels = ["Instagram", "Google Business"]
  p.asset = "photo"
  p.gallery = ["other"]
  assert.match(reviewError(p), /Google Business/)
  p.channelMedia = { "Google Business": [] }
  assert.equal(reviewError(p), "")
  p.variants.type = "Story"
  p.variants.firstComment = "Question"
  assert.match(reviewError(p), /Story/)
  assert.equal(firstComment(p, "Instagram"), "")
  p.variants.type = "Reel"
  assert.match(reviewError(p), /Reel/)
})

await test("video overrides, unsupported destinations and unavailable sources", () => {
  const p = createPost("Social", "a", "Title", "Description")
  p.channels = ["YouTube", "Google Business"]
  assert.match(reviewError(p), /video for YouTube/)
  p.video = true
  p.variants.videoSrc = "https://example.test/video.webm"
  assert.equal(videoSource(p), "")
  assert.match(reviewError(p), /available video/)
  p.variants.videoSrc = "/art/behind-the-bar.webm"
  assert.match(reviewError(p), /Google Business/)
  p.channelMedia = { "Google Business": [] }
  assert.equal(reviewError(p), "")
  assert.equal(channelPost(p, "Google Business").video, false)
  assert.equal(captionLimit(p, "Telegram"), 1024)
  p.channelMedia.Telegram = []
  assert.equal(captionLimit(p, "Telegram"), 4096)
})

await test("location overrides and hidden first comments never leak to other destinations", () => {
  const p = createPost("Social", "a", "Title", "Text")
  const brand = { location: "Organization" }
  p.variants.location = "Portland"
  p.variants.instagramLocation = "Division St"
  p.variants["firstComment-Threads"] = "More soon"
  assert.equal(postLocation(p, "Instagram", brand), "Division St")
  assert.equal(postLocation(p, "Facebook", brand), "Portland")
  assert.equal(postLocation(p, "X", brand), "")
  assert.equal(firstComment(p, "Threads"), "More soon")
  p.variants["firstEnabled-Threads"] = "off"
  assert.equal(firstComment(p, "Threads"), "")
  assert.equal(firstComment(p, "Instagram"), "")
})
