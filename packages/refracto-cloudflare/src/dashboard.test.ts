import { createServer } from "node:http"
import { json } from "node:stream/consumers"
import { githubHost } from "@better-apps/refracto/adapters/github/host"
import { imagesIn, runsIn } from "@better-apps/refracto/adapters/objectStorage"
import { projectObjects } from "@better-apps/refracto/adapters/projectObjects"
import type { RunStorybook } from "@better-apps/refracto/review/model"
import { describe, expect, it, onTestFinished, vi } from "vite-plus/test"
import { accessByRepository } from "./accessByRepository.ts"
import { createDashboard } from "./dashboard.ts"
import { fingerprintWith } from "./fingerprint.ts"
import { accountAt } from "./fixtures/accounts.ts"
import { memoryBucket } from "./fixtures/memoryBucket.ts"
import { image, picture, run } from "./fixtures/shopRun.ts"
import { openProject } from "./projectPages.ts"
import { r2Binding, type R2Bucket } from "./r2Binding.ts"
import type { Session, SessionHeader, SignIn } from "./signIn.ts"

const ORIGIN = "https://refracto.example.com"

/** Stands in for GitHub. Ada can push to the shop's repository, Bob can only see it, and Eve only has one of her own. */
async function startFakeGithub() {
  const commits: { branch: string; author: string; content: string }[] = []
  const trouble = { status: 0 }
  /** What GitHub knows about the branch of the run. */
  const pullRequests: { state: string; closedAt: string | null }[] = []

  const server = createServer(async (request, response) => {
    const person = request.headers.authorization?.replace("Bearer token-of-", "") ?? ""
    const send = <Body>(status: number, body: Body) => response.writeHead(status).end(JSON.stringify(body))

    if (request.url === "/repos/eve/rival") {
      send(person === "eve" ? 200 : 404, { permissions: { push: true } })
    } else if (person === "eve") {
      send(404, { message: "Not Found" })
    } else if (request.method === "PUT") {
      const body = await json(request)

      if (
        !(body instanceof Object) ||
        !("branch" in body) ||
        !("content" in body) ||
        body.content?.constructor !== String ||
        body.branch?.constructor !== String
      ) {
        throw new Error("Invalid commit request")
      }

      const { branch, content } = body
      commits.push({ branch, author: person, content: Buffer.from(content, "base64").toString() })
      send(200, { commit: { sha: `commit-${commits.length}` } })
    } else if (commits.length > 0 && request.url?.startsWith("/repos/ada/shop/contents/")) {
      send(200, [{ name: "linux-a.json", sha: `file-${commits.length}` }])
    } else if (request.url === `/repos/ada/shop/git/blobs/file-${commits.length}`) {
      response.end(commits.at(-1)?.content)
    } else if (request.url === "/repos/ada/shop/git/ref/heads/feature/buttons") {
      send(200, { object: { sha: `commit-${commits.length}` } })
    } else if (trouble.status) {
      send(trouble.status, { message: "Try again later" })
    } else if (request.url === "/graphql") {
      const nodes = pullRequests.map((pullRequest) => ({
        ...pullRequest,
        number: 7,
        title: "Round every button",
        headRefOid: "abc",
        headRepositoryOwner: { login: "ada" }
      }))

      send(200, { data: { repository: { head0: { nodes } } } })
    } else if (request.url === "/repos/ada/shop") {
      send(200, { permissions: { push: person === "ada" } })
    } else {
      send(404, { message: "Not Found" })
    }
  })

  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve))
  onTestFinished(() => void server.close())

  const address = server.address()

  if (!(address instanceof Object)) {
    throw new Error("Expected a listening TCP server")
  }

  return { commits, pullRequests, trouble, url: `http://127.0.0.1:${address.port}` }
}

const SHOP = { organization: "contoso", project: "shop", repository: "ada/shop" }
const RIVAL = { organization: "fabrikam", project: "rival", repository: "eve/rival" }

interface DashboardChoices {
  isolatesRuns?: boolean
  signIn?: Partial<SignIn>
}

/** Opens a dashboard with one run, and signs people in by the name in a header. */
async function openDashboard(options: DashboardChoices = {}) {
  const bucket = memoryBucket()
  const objects = projectObjects(r2Binding(bucket), SHOP)
  await imagesIn(objects).write(image, picture)
  await imagesIn(objects).previews.write(image, picture)
  await runsIn(objects).saveRun(run)

  return openDashboardOf(SHOP, bucket, options)
}

async function openDashboardOf(
  organization: typeof SHOP,
  bucket: R2Bucket,
  { isolatesRuns = false, signIn = {} }: DashboardChoices = {}
) {
  const github = await startFakeGithub()
  const host = githubHost({ apiUrl: github.url })
  const objects = projectObjects(r2Binding(bucket), organization)

  const project = openProject({
    hideAddress: fingerprintWith("only-for-this-test"),
    id: organization.project,
    name: "@contoso/shop",
    objects,
    access: accessByRepository({ host, repository: organization.repository }),
    storybooks: {
      isolatesRuns,
      has: async (runId) => runId !== run.id,
      letIn: async (runId, page) => `https://storybooks.example.com/${runId}/${page}`
    },
    host,
    repository: organization.repository,
    folder: "apps/shop"
  })

  const answer = createDashboard({
    assets: {
      fetch: async ({ url }) =>
        url.endsWith(".png")
          ? new Response(picture)
          : new Response("<!doctype html>", { headers: { "content-type": "text/html" } })
    },
    signIn: {
      ways: ["github"],
      start: async () => Response.redirect("https://github.com/login"),
      finish: async () => new Response("signed in"),
      async findSession({ headers }): Promise<Session | null> {
        const name = headers.get("x-person")

        return name
          ? {
              reviewer: {
                id: name,
                name,
                email: `${name}@example.com`,
                accounts: accountAt("github.com", name, `token-of-${name}`)
              },
              readHeaders: () => []
            }
          : null
      },
      ...signIn
    },
    findProject: async (id) => (id === null || id === organization.project ? project : null)
  })

  const send = (path: string, person?: string, init: RequestInit = {}) =>
    answer(
      new Request(`${ORIGIN}${path}`, {
        ...init,
        headers: { ...Object.fromEntries(new Headers(init.headers)), ...(person && { "x-person": person }) }
      })
    )

  const approve = async (person: string, { origin = ORIGIN } = {}) => {
    const detail: { changes: { id: string; shots: { id: string }[] }[] } = await (
      await send(`/api/runs/${run.id}`, "ada")
    ).json()

    return send(`/api/runs/${run.id}/review`, person, {
      method: "POST",
      headers: { "content-type": "application/json", origin },
      body: JSON.stringify({
        verdicts: Object.fromEntries(
          detail.changes.map(({ id, shots }) => [id, Object.fromEntries(shots.map((shot) => [shot.id, "approved"]))])
        ),
        acceptedIssues: {},
        note: ""
      })
    })
  }

  const { loadRun, saveRun, started } = runsIn(objects)

  return {
    approve,
    bucket,
    commits: github.commits,
    pullRequests: github.pullRequests,
    trouble: github.trouble,
    send,
    saveRun,
    startRun: ({ id, branch = "feature/buttons" }: { id: string; branch?: string }) =>
      started.save({
        id,
        branch,
        project: "shop",
        commit: "abc",
        title: "Bigger buttons",
        author: null,
        startedAt: new Date().toISOString(),
        isUploadingStorybook: false,
        hasStopped: false
      }),
    loadRun: () => loadRun(run.id)
  }
}

it("asks everyone to sign in first", async () => {
  const { send } = await openDashboard()
  const page = await send("/runs")

  expect(page.status).toBe(302)
  expect(page.headers.get("location")).toBe("https://github.com/login")
  expect((await send("/comment/../runs")).status).toBe(302)
  expect((await send("/api/runs")).status).toBe(401)
  expect(await (await send("/auth/callback/github")).text()).toBe("signed in")
})

it("shows the images of the pull request comment without a sign-in, because GitHub loads them", async () => {
  const { send } = await openDashboard()

  expect((await send("/comment/logo.svg")).status).toBe(200)

  const drawing = await send(`/comment/pictures/${image}.svg?areas=1-2-3-4`)
  expect(drawing.headers.get("content-type")).toBe("image/svg+xml")
  expect(await drawing.text()).toContain(Buffer.from(picture).toString("base64"))
  expect((await send(`/comment/pictures/${"0".repeat(64)}.svg`)).status).toBe(404)
  expect((await send(`/api/pictures/${image}`)).status).toBe(401)
})

it("draws the card of the pull request comment without a sign-in", async () => {
  const { send } = await openDashboard()
  const card = await send("/comment/cards/97b93b9/passed-0-329-storybook.svg")

  expect(card.headers.get("content-type")).toBe("image/svg+xml")

  const drawing = await card.text()

  expect(drawing).toContain("Checked 329 stories at 97b93b9")
  expect(drawing).toContain(Buffer.from(picture).toString("base64"))
  expect(await (await send("/comment/cards/review-button-storybook.svg")).text()).toContain("Open the review")
  expect((await send("/comment/cards/97b93b9/anything.svg")).status).toBe(404)
})

it("shows runs and pictures to people who can see the repository", async () => {
  const { send } = await openDashboard()
  const runs: { id: string }[] = await (await send("/api/runs", "bob")).json()

  expect(runs.map(({ id }) => id)).toEqual([run.id])
  expect(new Uint8Array(await (await send(`/api/pictures/${image}`, "bob")).arrayBuffer())).toEqual(picture)
  expect((await send("/api/runs", "eve")).status).toBe(403)
  expect((await send("/api/runs?limit=5", "eve")).status).toBe(403)
  expect((await send(`/api/runs/${run.id}/record`, "eve")).status).toBe(403)
  expect((await send(`/api/runs/${run.id}/record`, "bob")).status).toBe(200)
  expect((await send("/runs", "bob")).headers.get("content-security-policy")).toBe("frame-ancestors 'none'")
})

it("stops asking for a review once the pull request is merged, and takes no more decisions", async () => {
  const { approve, commits, loadRun, pullRequests, send } = await openDashboard()

  const readOutcomes = async (): Promise<string[]> => {
    const runs: { outcome: string }[] = await (await send("/api/runs", "bob")).json()

    return runs.map(({ outcome }) => outcome)
  }

  pullRequests.push({ state: "MERGED", closedAt: "2026-01-02T00:00:00Z" })

  expect(await readOutcomes()).toEqual(["closed"])
  expect(await loadRun()).toMatchObject({ isClosed: true })

  const refused = await approve("ada")
  expect(refused.status).toBe(409)
  expect(await refused.json()).toMatchObject({ message: expect.stringContaining("merged or closed") })
  expect(commits).toEqual([])
})

it("finds an older run whose pull request was merged, although nobody has listed it since", async () => {
  const { loadRun, pullRequests, send } = await openDashboard()

  const find = async (state: string): Promise<string[]> => {
    const runs: { id: string }[] = await (await send(`/api/runs?state=${state}`, "bob")).json()

    return runs.map(({ id }) => id)
  }

  pullRequests.push({ state: "MERGED", closedAt: "2026-01-02T00:00:00Z" })

  expect(await find("review")).toEqual([])
  expect(await find("closed")).toEqual([run.id])
  expect(await loadRun()).toMatchObject({ isClosed: true })
})

it("says that a run is closed when a program reads it first", async () => {
  const { pullRequests, send } = await openDashboard()
  pullRequests.push({ state: "MERGED", closedAt: "2026-01-02T00:00:00Z" })

  expect(await (await send(`/api/runs/${run.id}/record`, "bob")).json()).toMatchObject({
    outcome: "closed",
    run: { id: run.id, isClosed: true }
  })
})

it("marks no story as flaky from a page that was open before the merge", async () => {
  const { commits, pullRequests, send } = await openDashboard()
  pullRequests.push({ state: "MERGED", closedAt: "2026-01-02T00:00:00Z" })

  const refused = await send(`/api/runs/${run.id}/flaky-stories`, "ada", {
    method: "PUT",
    headers: { "content-type": "application/json", origin: ORIGIN },
    body: JSON.stringify({ storyIds: ["button--primary"], isFlaky: true })
  })

  expect(refused.status).toBe(409)
  expect(commits).toEqual([])
})

it.each([429, 502])("doesn't lock anyone out when GitHub answers with %i", async (status) => {
  const { send, trouble } = await openDashboard()
  const review = { method: "POST", headers: { "content-type": "application/json", origin: ORIGIN }, body: "{}" }
  trouble.status = status
  const refused = await send("/api/runs", "bob")

  expect(refused.status).toBe(503)
  expect(await refused.json()).toEqual({
    message: "GitHub isn’t answering right now. Try again in a minute.",
    code: "notAnswering"
  })
  expect((await send("/storybooks/2026-01-07T12-00-00-000Z/", "bob")).status).toBe(503)
  expect((await send(`/api/runs/${run.id}/review`, "ada", review)).status).toBe(503)

  trouble.status = 0

  expect((await send("/api/runs", "bob")).status).toBe(200)
})

it("lets people who can see the repository into a run's Storybook", async () => {
  const { saveRun, send } = await openDashboard()
  const page = "/storybooks/2026-01-07T12-00-00-000Z/?path=/story/button--primary"
  await saveRun({ ...run, id: "2026-01-07T12-00-00-000Z" })

  expect((await send(page)).headers.get("location")).toBe("https://github.com/login")
  expect((await send(page, "bob")).headers.get("location")).toBe(
    "https://storybooks.example.com/2026-01-07T12-00-00-000Z/?path=/story/button--primary"
  )
  expect((await send(page, "eve")).status).toBe(403)
})

it("links every run to its own Storybook, if it has one", async () => {
  const { saveRun, send } = await openDashboard()
  const other = "2026-01-07T12-00-00-000Z"
  await saveRun({ ...run, id: other, branch: "main" })
  const read = async (path: string): Promise<{ storybook: RunStorybook }> => await (await send(path, "bob")).json()

  expect((await read(`/api/runs/${run.id}`)).storybook).toEqual({ state: "missing" })
  expect((await read(`/api/runs/${other}`)).storybook).toEqual({
    state: "ready",
    url: `/projects/shop/storybooks/${other}`
  })
  expect((await read("/api/project")).storybook).toEqual({ state: "ready", url: `/projects/shop/storybooks/${other}` })
})

it("opens the Storybook of a run while its pictures are taken", async () => {
  const { send, startRun } = await openDashboard()
  const id = "2026-01-08T12-00-00-1-1Z"
  await startRun({ id })

  expect(await (await send(`/api/runs/${id}`, "bob")).json()).toMatchObject({
    outcome: "capturing",
    storybook: { state: "ready", url: `/projects/shop/storybooks/${id}` }
  })
  expect((await send(`/storybooks/${id}/`, "bob")).headers.get("location")).toBe(
    `https://storybooks.example.com/${id}/`
  )
})

it("never opens the Storybook of a fork, whose code could read the other Storybooks", async () => {
  const { saveRun, send, startRun } = await openDashboard()
  await saveRun({ ...run, id: "2026-01-08T12-00-00-000Z", branch: "eve:feature/buttons" })
  const page = await send("/storybooks/2026-01-08T12-00-00-000Z/", "ada")

  expect([page.status, page.headers.get("location")]).toEqual([403, null])
  expect(await (await send("/api/runs/2026-01-08T12-00-00-000Z", "ada")).json()).toMatchObject({
    storybook: { state: "missing" }
  })
  await startRun({ id: "2026-01-08T13-00-00-1-1Z", branch: "eve:feature/buttons" })
  expect((await send("/storybooks/2026-01-08T13-00-00-1-1Z/", "ada")).status).toBe(403)
  // Nobody knows where the Storybook of an unknown run is from.
  expect((await send("/storybooks/2026-01-09T12-00-00-000Z/", "ada")).status).toBe(404)
})

it("opens the Storybook of a fork when each run has an address of its own", async () => {
  const { saveRun, send } = await openDashboard({ isolatesRuns: true })
  const id = "2026-01-08T12-00-00-000Z"
  await saveRun({ ...run, id, branch: "eve:feature/buttons" })

  expect((await send(`/storybooks/${id}/`, "bob")).headers.get("location")).toContain(id)
  expect(await (await send(`/api/runs/${id}`, "bob")).json()).toMatchObject({ storybook: { state: "ready" } })
})

it("says before a review whether someone can send one, and where it goes", async () => {
  const { send, trouble } = await openDashboard()
  const ask = async (person: string) => (await send("/api/review-access", person)).json()

  const place = { repository: { name: "ada/shop", url: "https://github.com/ada/shop" }, folder: "apps/shop" }

  expect(await ask("ada")).toEqual({ ...place, refusal: null, isUnknown: false })
  expect(await ask("bob")).toEqual({
    ...place,
    refusal: { reason: "cannotPush", message: "Only people who can push to ada/shop can review its changes." },
    isUnknown: false
  })
  expect((await send("/api/review-access", "eve")).status).toBe(403)

  // Nobody can tell then, so the page doesn't say that they can't.
  trouble.status = 502
  expect(await ask("bob")).toEqual({ ...place, refusal: null, isUnknown: true })
})

it("tells what someone may do in a project before they open it", async () => {
  const { send, trouble } = await openDashboard()
  const ask = async (person: string) => (await send("/api/projects/shop/review-access", person)).json()

  expect(await ask("ada")).toMatchObject({ refusal: null, isUnknown: false })
  expect(await ask("bob")).toMatchObject({ refusal: { reason: "cannotPush" }, isUnknown: false })
  expect((await send("/api/projects/shop/review-access", "eve")).status).toBe(403)
  expect((await send("/api/projects/rival/review-access", "ada")).status).toBe(404)
  expect((await send("/api/projects/shop/review-access")).status).toBe(401)

  trouble.status = 500
  expect(await ask("ada")).toMatchObject({ refusal: null, isUnknown: true })
})

it("commits an approval to the pull request's branch in the reviewer's name", async () => {
  const { approve, commits, loadRun } = await openDashboard()

  expect((await approve("ada")).status).toBe(200)
  expect(commits).toEqual([{ branch: "feature/buttons", author: "ada", content: expect.stringContaining(image) }])
  expect(await loadRun()).toMatchObject({
    results: [{ decisions: { image: "accepted" } }],
    review: { reviewer: { name: "ada" } }
  })
})

it("takes a review back in the reviewer's name, until the pull request is merged", async () => {
  const { approve, commits, loadRun, pullRequests, send } = await openDashboard()

  const takeBack = (person: string) =>
    send(`/api/runs/${run.id}/review`, person, {
      method: "DELETE",
      headers: { "content-type": "application/json", origin: ORIGIN },
      body: "{}"
    })

  await approve("ada")
  expect((await takeBack("bob")).status).toBe(403)
  expect((await takeBack("ada")).status).toBe(200)
  expect(commits).toHaveLength(2)
  expect(commits[1]).toMatchObject({ branch: "feature/buttons", author: "ada" })
  expect(commits[1]?.content).not.toContain(image)
  expect(await loadRun()).toMatchObject({ results: [{ decisions: { image: null } }], review: null })

  await approve("ada")
  pullRequests.push({ state: "MERGED", closedAt: "2026-01-02T00:00:00Z" })
  // The dashboard remembers for a minute how the pull request stands.
  vi.useFakeTimers({ now: Date.now() + 61_000, toFake: ["Date"] })
  onTestFinished(() => void vi.useRealTimers())

  const refused = await takeBack("ada")
  expect(refused.status).toBe(409)
  expect(await refused.json()).toMatchObject({ code: "runClosed" })
  expect(commits).toHaveLength(3)
})

it("still opens and approves a run that is too old for the list, because its pull request links to it", async () => {
  const { approve, commits, saveRun, send } = await openDashboard()
  const newer = Array.from({ length: 40 }, (_value, index) => ({ ...run, id: `2027-01-01T00-00-${10 + index}-000Z` }))
  await Promise.all(newer.map(saveRun))
  const listed: { id: string }[] = await (await send("/api/runs", "ada")).json()

  expect(listed.map(({ id }) => id)).not.toContain(run.id)
  expect((await approve("ada")).status).toBe(200)
  expect(commits).toHaveLength(1)
})

it("takes no review from someone who can't push, or from another website", async () => {
  const { approve, commits, loadRun } = await openDashboard()

  expect((await approve("bob")).status).toBe(403)
  expect((await approve("ada", { origin: "https://evil.example.com" })).status).toBe(403)
  expect(commits).toEqual([])
  expect((await loadRun())?.review).toBeNull()
})

it("opens a Storybook at an address with the project's ID, but not one of another project", async () => {
  const { saveRun, send } = await openDashboard()
  const id = "2026-01-07T12-00-00-000Z"
  await saveRun({ ...run, id })

  expect((await send(`/projects/shop/storybooks/${id}/`, "bob")).headers.get("location")).toContain(id)
  expect((await send(`/projects/rival/storybooks/${id}/`, "bob")).status).toBe(404)
})

describe("another organization in the same bucket", () => {
  /** Eve can do everything in the dashboard of her own organization. */
  async function openRival() {
    const shop = await openDashboard()
    const rival = await openDashboardOf(RIVAL, shop.bucket)

    const send = (path: string, method = "GET", body = {}) =>
      rival.send(path, "eve", {
        method,
        ...(method !== "GET" && {
          headers: { "content-type": "application/json", origin: ORIGIN },
          body: JSON.stringify(body)
        })
      })

    return { shop, send }
  }

  it("sees none of the runs and pictures", async () => {
    const { shop, send } = await openRival()

    expect(await (await send("/api/runs")).json()).toEqual([])
    expect((await send(`/api/runs/${run.id}`)).status).toBe(404)
    expect((await send(`/api/pictures/${image}`)).status).toBe(404)
    expect((await send(`/api/previews/${image}`)).status).toBe(404)
    expect((await send(`/comment/pictures/${image}.svg`)).status).toBe(404)
    // The same addresses work in the organization that has them.
    expect((await shop.send(`/api/runs/${run.id}`, "bob")).status).toBe(200)
    expect((await shop.send(`/api/previews/${image}`, "bob")).status).toBe(200)
    expect((await shop.send(`/comment/pictures/${image}.svg`)).status).toBe(200)
  })

  it.each(["../../contoso/shop/runs/", "..%2F..%2Fcontoso%2Fshop%2Fruns%2F"])(
    "gets nothing by leaving its folder with %s",
    async (way) => {
      const { send } = await openRival()

      expect(await (await send(`/api/runs/${way}${run.id}`)).text()).not.toContain(run.title)
    }
  )

  it("changes nothing", async () => {
    const { shop, send } = await openRival()
    const before = await shop.loadRun()

    const answers = await Promise.all([
      send(`/api/runs/${run.id}/review`, "POST", { verdicts: {}, acceptedIssues: {}, note: "Not yours" }),
      send(`/api/runs/${run.id}/review`, "DELETE"),
      send(`/api/runs/${run.id}/conversations`, "POST", { text: "Not yours" }),
      send(`/api/runs/${run.id}/flaky-stories`, "PUT", { storyIds: ["button--primary"], isFlaky: true })
    ])

    expect(answers.map(({ ok }) => ok)).toEqual([false, false, false, false])
    expect(await shop.loadRun()).toEqual(before)
  })

  it("can have a run of the same ID without touching the other", async () => {
    const { shop, send } = await openRival()
    const objects = projectObjects(r2Binding(shop.bucket), RIVAL)
    await runsIn(objects).saveRun({ ...run, title: "The rival's run" })

    expect(await (await send(`/api/runs/${run.id}`)).json()).toMatchObject({ title: "The rival's run" })
    expect((await shop.loadRun())?.title).toBe(run.title)
  })
})

describe("signing in on a page of the app", () => {
  it("opens that page and the app's code for everyone, and nothing else", async () => {
    const { send } = await openDashboard()

    expect((await send("/sign-in?page=%2Fruns")).status).toBe(200)
    expect((await send("/terminal")).status).toBe(200)
    expect((await send("/assets/index.js")).status).toBe(200)
    expect((await send("/runs")).status).toBe(302)
    expect((await send("/sign-in/../api/project")).status).toBe(401)
    expect((await send(`/api/runs/${run.id}`)).status).toBe(401)
  })

  it("tells everyone which ways there are to sign in", async () => {
    const { send } = await openDashboard({ signIn: { ways: ["google", "email"] } })

    expect(await (await send("/auth/ways")).json()).toEqual(["google", "email"])
  })

  it("sends a renewed session along, and lets no cache keep it", async () => {
    const accounts = accountAt("github.com", "ada", "token-of-ada")
    const reviewer = { id: "ada", name: "ada", email: "ada@example.com", accounts }

    const renewed: readonly SessionHeader[] = [
      ["set-cookie", "session=new; HttpOnly"],
      ["set-cookie", "account=new"]
    ]

    const findSession = async () => ({ reviewer, readHeaders: () => renewed })
    const { send } = await openDashboard({ signIn: { findSession } })
    const answer = await send(`/api/pictures/${image}`)

    expect(answer.status).toBe(200)
    expect(answer.headers.getSetCookie()).toEqual(["session=new; HttpOnly", "account=new"])
    expect(answer.headers.get("cache-control")).toBe("no-store")
  })

  it("shows no data while nobody can tell who someone is", async () => {
    const { send } = await openDashboard({ signIn: { findSession: async () => "unknown" } })

    expect((await send("/runs")).status).toBe(200)
    expect((await send(`/api/runs/${run.id}`)).status).toBe(503)
    expect((await send(`/storybooks/${run.id}/`)).status).toBe(503)
  })
})
