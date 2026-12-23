import { createServer } from "node:http"
import type { AddressInfo } from "node:net"
import path from "node:path"
import { json } from "node:stream/consumers"
import { afterEach, expect, it, onTestFinished, vi } from "vitest"
import type { StoryToReview } from "../contracts/reporter.ts"
import type { RunRecord } from "../contracts/runRecord.ts"
import { createResult, createRun, passedSummary } from "../fixtures/results.ts"
import { createTemporaryFolder } from "../fixtures/temporaryFolder.ts"
import { githubActions } from "./githubActions.ts"

interface Comment {
  id: number
  user: { login: string } | null
  body: string
}

const ownRun = { branch: "buttons", commit: "new" }

function story(title: string, name: string, changes: Partial<StoryToReview> = {}): StoryToReview {
  return {
    storyId: `${title}--${name}`.toLowerCase(),
    title,
    name,
    reasons: ["new"],
    difference: null,
    unstable: false,
    ...changes
  }
}

/** Stands in for GitHub, with one pull request whose newest commit is `new`. */
async function startFakeGithub(label: string, comments: Comment[] = []) {
  const server = createServer(async (request, response) => {
    const { pathname, searchParams } = new URL(request.url ?? "", "http://localhost")
    const send = (status: number, body: unknown) => response.writeHead(status).end(JSON.stringify(body))
    const route = `${request.method} ${pathname.replace("/repos/shop/web/", "")}`

    if (request.headers.authorization !== "Bearer token") {
      send(401, { message: "Bad credentials" })
    } else if (route === "GET pulls") {
      send(200, searchParams.get("head") === label ? [{ number: 7, head: { sha: "new" } }] : [])
    } else if (route === "GET issues/7/comments") {
      const [size, page] = [Number(searchParams.get("per_page")), Number(searchParams.get("page"))]
      send(200, comments.slice((page - 1) * size, page * size))
    } else if (route === "POST issues/7/comments") {
      const { body } = (await json(request)) as Comment
      comments.push({ id: comments.length + 1, user: { login: "github-actions[bot]" }, body })
      send(201, {})
    } else {
      const comment = comments.find(({ id }) => route === `PATCH issues/comments/${id}`)
      Object.assign(comment ?? {}, (await json(request)) as object)
      send(comment ? 200 : 404, { message: "Not Found" })
    }
  })
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve))
  onTestFinished(() => void server.close())
  vi.stubEnv("GITHUB_API_URL", `http://127.0.0.1:${(server.address() as AddressInfo).port}`)
  vi.stubEnv("GITHUB_REPOSITORY", "shop/web")
  vi.stubEnv("GITHUB_STEP_SUMMARY", path.join(await createTemporaryFolder(), "summary.md"))
  vi.stubEnv("GITHUB_OUTPUT", "")
  vi.stubEnv("GITHUB_TOKEN", "token")
  vi.stubEnv("REFRACTO_ADDRESS", "https://refracto.example.com")

  return {
    comments,
    report: (changes: Partial<RunRecord>, toReview = [story("Button", "Primary")]) =>
      githubActions().reporter.write(
        { ...createRun([]), ...changes },
        { ...passedSummary, passed: toReview.length === 0, toReview },
        "unused"
      )
  }
}

afterEach(() => vi.unstubAllEnvs())

it("links to the review in one comment, and changes it with every run", async () => {
  const { comments, report } = await startFakeGithub("shop:buttons")
  await report({ ...ownRun, id: "run-1" })
  expect(comments.map(({ body }) => body)).toEqual([expect.stringContaining("https://refracto.example.com/runs/run-1")])

  await report({ ...ownRun, id: "run-2" })
  expect(comments).toHaveLength(1)
  expect(comments[0]?.body).toContain("https://refracto.example.com/runs/run-2")

  await report({ ...ownRun, id: "run-3" }, [])
  expect(comments).toHaveLength(1)
  expect(comments[0]?.body).toContain("Nothing left to review")
})

it("tags what is unusual about a story, and links to it", async () => {
  const { comments, report } = await startFakeGithub("shop:buttons")
  const results = ["a", "a", "b", "c"].map((storyId) => createResult({ storyId }))
  await report({ ...ownRun, id: "run-1", results }, [
    story("Surfaces/Card", "Large", { reasons: ["changed", "accessibility"], difference: 0.25 }),
    story("Card", "Small", { reasons: ["changed"], difference: 0.001 }),
    story("Menu", "Open", { unstable: true })
  ])
  const lines = comments[0]!.body.split("\n")
  const rows = lines
    .filter((line) => line.startsWith("| <a"))
    .map((line) => line.replaceAll(/<img [^>]*alt="([^"]*)">/g, "[$1]").replaceAll(/<[^>]+>/g, ""))

  expect(lines[1]).toContain("3 of 3 stories to review")
  expect(rows).toEqual([
    "| Card Large | [Accessibility] 25.00% |",
    "| Card Small | 0.10% |",
    "| Menu Open | [New] [Flaky] |"
  ])
  expect(comments[0]?.body).toContain('href="https://refracto.example.com/runs/run-1/surfaces%2Fcard--large"')
})

it("keeps a long list short, and links to the rest", async () => {
  const { comments, report } = await startFakeGithub("shop:buttons")
  await report(
    ownRun,
    Array.from({ length: 30 }, (_value, index) => story("Menu", `Item ${index}`))
  )

  expect(comments[0]?.body.match(/alt="New"/g)).toHaveLength(8)
  expect(comments[0]?.body).toContain(">22 more</a>")
})

it("shows a story's name as plain text, whatever it contains", async () => {
  const { comments, report } = await startFakeGithub("shop:buttons")
  const name = "@ada | <img src=x> [a](http://b) `**#7**`\n"
  await report(ownRun, [story("Größe", `${name}${"x".repeat(100)}`)])
  const row = comments[0]!.body.split("\n").find((line) => line.startsWith("| <a"))!
  const [, shown = ""] = /<\/a> (.*?) \|/.exec(row) ?? []

  expect(row).toContain("<b>Größe</b>")
  expect(shown).toMatch(/^[a-z\d &#;]+$/i)
  expect(shown.replaceAll(/&#(\d+);/g, (_match, code) => String.fromCodePoint(Number(code)))).toBe(
    `${name}${"x".repeat(80 - name.length)}…`
  )
})

it("stays quiet when there is nothing to review, and when a newer commit is there already", async () => {
  const { comments, report } = await startFakeGithub("shop:buttons")
  await report(ownRun, [])
  await report({ ...ownRun, commit: "old" })
  await report({ ...ownRun, branch: "main" })

  expect(comments).toEqual([])
})

it("finds a fork's pull request, and doesn't take someone else's comment for its own", async () => {
  const others = Array.from({ length: 100 }, (_value, index) => ({
    id: index + 1,
    user: index === 0 ? null : { login: "eve" },
    body: "<!-- refracto -->"
  }))
  const { comments, report } = await startFakeGithub("ada:buttons", others)
  await report({ ...ownRun, branch: "ada:buttons" })
  await report({ ...ownRun, branch: "ada:buttons", id: "run-2" })

  expect(comments).toHaveLength(101)
  expect(comments.slice(0, 100).every(({ body }) => body === "<!-- refracto -->")).toBe(true)
  expect(comments[100]?.body).toContain("push them to the fork")
  expect(comments[100]?.body).toContain("run-2")
})

it("needs the dashboard's address, and says when GitHub refuses", async () => {
  const { comments, report } = await startFakeGithub("shop:buttons")
  vi.stubEnv("REFRACTO_ADDRESS", "")
  await report(ownRun)
  expect(comments).toEqual([])

  vi.stubEnv("REFRACTO_ADDRESS", "https://refracto.example.com")
  vi.stubEnv("GITHUB_TOKEN", "expired")
  await expect(report(ownRun)).rejects.toThrow("401 (Bad credentials)")
})
