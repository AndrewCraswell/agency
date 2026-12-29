import { createServer } from "node:http"
import { json } from "node:stream/consumers"
import { onTestFinished } from "vite-plus/test"
import { z } from "zod"
import type { GithubApiOptions } from "../adapters/github/api.ts"
import { hashBytes } from "../hash.ts"

export interface FakeComment {
  id: number
  user: { login: string } | null
  body: string
}

/** Stands in for GitHub, with one pull request in `shop/web` whose newest commit is `new`, and one busy workflow run. */
export async function startFakeGithub(label: string, comments: FakeComment[] = []) {
  /** The newest state of each check by its name, such as "pending, Taking pictures". */
  const statuses: Record<string, string> = {}
  /** Where the details of each check lead. */
  const links: Record<string, string> = {}

  type FakeRun = { status: string; conclusion: string | null; run_attempt: number }

  const run: FakeRun = { status: "in_progress", conclusion: null, run_attempt: 1 }
  const artifacts: { name: string; created_at: string }[] = []
  /** Answers these requests with an error. */
  const trouble = { status: 0, unchangedAnswers: 0 }

  const server = createServer(async (request, response) => {
    const { pathname, searchParams } = new URL(request.url ?? "", "http://localhost")
    const route = `${request.method} ${pathname.replace("/repos/shop/web/", "")}`

    const send = <Body>(status: number, body: Body) => {
      const text = JSON.stringify(body)
      const etag = `"${hashBytes(new TextEncoder().encode(text))}"`

      if (request.headers["if-none-match"] === etag) {
        trouble.unchangedAnswers += 1
        response.writeHead(304).end()
      } else {
        response.writeHead(status, { etag }).end(text)
      }
    }

    if (request.headers.authorization !== "Bearer token") {
      send(401, { message: "Bad credentials" })
    } else if (trouble.status) {
      send(trouble.status, { message: "Try again later" })
    } else if (route === "GET pulls") {
      send(
        200,
        searchParams.get("head") === label
          ? [
              {
                number: 7,
                title: "Rounder buttons",
                html_url: "https://github.com/ada/shop/pull/7",
                head: { sha: "new" }
              }
            ]
          : []
      )
    } else if (route === "GET issues/7/comments") {
      const [size, page] = [Number(searchParams.get("per_page")), Number(searchParams.get("page"))]
      send(200, comments.slice((page - 1) * size, page * size))
    } else if (route === "POST issues/7/comments") {
      const { body } = z.object({ body: z.string() }).parse(await json(request))
      comments.push({ id: comments.length + 1, user: { login: "github-actions[bot]" }, body })
      send(201, {})
    } else if (route.startsWith("POST statuses/")) {
      const status = z
        .object({ context: z.string(), description: z.string(), state: z.string(), target_url: z.string() })
        .parse(await json(request))

      statuses[status.context] = `${status.state}, ${status.description}`
      links[status.context] = status.target_url
      send(201, {})
    } else if (route === "GET actions/runs/5") {
      send(200, run)
    } else if (route === "GET actions/runs/5/artifacts") {
      send(200, { artifacts: artifacts.filter(({ name }) => name === searchParams.get("name")) })
    } else {
      const comment = comments.find(({ id }) => route === `PATCH issues/comments/${id}`)
      Object.assign(comment ?? {}, await json(request))
      send(comment ? 200 : 404, { message: "Not Found" })
    }
  })

  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve))
  const address = server.address()

  if (!(address instanceof Object)) {
    throw new Error("Expected a listening TCP server")
  }

  onTestFinished(() => void server.close())

  const api: GithubApiOptions = {
    repository: "shop/web",
    readToken: async () => "token",
    apiUrl: `http://127.0.0.1:${address.port}`
  }

  return { api, artifacts, comments, links, run, statuses, trouble }
}
