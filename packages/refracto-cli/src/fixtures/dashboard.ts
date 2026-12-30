import { mkdir, mkdtemp, rm } from "node:fs/promises"
import { createServer, type IncomingMessage, type ServerResponse } from "node:http"
import { tmpdir } from "node:os"
import path from "node:path"
import { stripVTControlCharacters } from "node:util"
import { initTestRepository } from "@better-apps/refracto/fixtures/gitRepository"
import { createTemporaryFolder } from "@better-apps/refracto/fixtures/temporaryFolder"
import { runOrFail } from "@better-apps/refracto/project/processes"
import { handleReviewRequest } from "@better-apps/refracto/review/handleRequest"
import type { StreamedSource } from "@better-apps/refracto/review/streamedSource"
import { CONNECTIONS_HEADER, type TerminalProblem } from "@better-apps/refracto/review/terminalSignIn"
import { onTestFinished, vi } from "vite-plus/test"
import { z } from "zod"
import type { KeyStore } from "../signIn/keyStore.ts"
import { saveSignIn } from "../signIn/savedSignIn.ts"

export const CODE = "WDJB-MJHT"
const SECRET = "only-the-command-knows-this"
const ALEX = { id: "alex", name: "Alex Kim", email: "alex@contoso.com" }

interface FakeAnswer {
  status?: number
  headers?: Readonly<Record<string, string>>
  body: object | Uint8Array
}

interface FakeDashboard {
  address: string
  /** What the page has answered so far. */
  state: "approved" | "waiting" | TerminalProblem
  /** The tokens that count. */
  tokens: Set<string>
  requests: string[]
  /** The network is away. */
  isDown: boolean
  secondsLeft: number
  /** Another website that the link leads to. */
  linkTo: string
  /** What the commands sent along to use an account at GitHub. */
  connections: string[]
  /** The connection has run out, so the next answer brings a new one. */
  renewsConnection: boolean
  /** What the lists of projects and runs answer, by the address that asks. */
  lists: Map<string, readonly object[]>
  /** What else a project answers, by the address that asks. */
  answers: Map<string, FakeAnswer>
  /** Answers everything about the project "Shop" the way the real server does. */
  source: StreamedSource | null
}

type Answer = Readonly<Record<string, number | string | readonly object[] | readonly string[]>> | readonly object[]

/** Answers the way the dashboard does. A test says what happens in the browser. */
export async function openDashboard() {
  const dashboard: FakeDashboard = {
    address: "",
    state: "waiting",
    tokens: new Set(),
    requests: [],
    isDown: false,
    secondsLeft: 60,
    linkTo: "",
    connections: [],
    renewsConnection: false,
    lists: new Map(),
    answers: new Map(),
    source: null
  }

  let made = 0
  let sealed = 0

  async function answer(request: IncomingMessage, response: ServerResponse) {
    const name = `${request.method} ${request.url}`
    const token = request.headers.authorization?.replace("Bearer ", "") ?? ""
    dashboard.requests.push(name)

    const connection = String(request.headers[CONNECTIONS_HEADER] ?? "")

    if (connection) {
      dashboard.connections.push(connection)
    }

    const sendConnection = () => {
      sealed += 1
      response.setHeader(CONNECTIONS_HEADER, `github.com=sealed-${sealed}`)
    }

    const send = (status: number, body?: Answer) =>
      response.writeHead(status, { "content-type": "application/json" }).end(body && JSON.stringify(body))

    if (dashboard.isDown) {
      return response.destroy()
    }

    switch (name) {
      case "POST /auth/terminal":
        return send(200, {
          secret: SECRET,
          code: CODE,
          page: `${dashboard.address}/terminal`,
          link: `${dashboard.linkTo || dashboard.address}/terminal#${CODE}`,
          secondsLeft: dashboard.secondsLeft,
          pollSeconds: 0.01
        })
      case "POST /auth/terminal/token": {
        const { secret } = JSON.parse(Buffer.concat(await request.toArray()).toString("utf8"))

        if (secret !== SECRET || dashboard.state === "waiting") {
          return send(202, {})
        }

        if (dashboard.state !== "approved") {
          return send(410, { message: "No.", reason: dashboard.state })
        }

        made += 1
        dashboard.tokens.add(`refracto_${made}`)

        return send(200, { token: `refracto_${made}`, endsAt: "2027-03-28T10:00:00.000Z" })
      }

      case "POST /auth/terminal/connection":
        return dashboard.tokens.has(token)
          ? send(200, {
              secret: SECRET,
              code: CODE,
              page: `${dashboard.address}/terminal`,
              link: `${dashboard.address}/terminal?connect=github.com#${CODE}`,
              secondsLeft: dashboard.secondsLeft,
              pollSeconds: 0.01
            })
          : send(401, { message: "You're signed out." })
      case "POST /auth/terminal/connection/result":
        if (dashboard.state === "waiting") {
          return send(202, {})
        }

        if (dashboard.state !== "approved") {
          return send(410, { message: "No.", reason: dashboard.state })
        }

        sendConnection()

        return send(200, { host: "github.com", service: "GitHub", account: "alexkim" })
      case "DELETE /auth/connections/github.com":
        return send(204)
      case "POST /auth/terminal/stop":
        dashboard.state = "stopped"

        return send(204)
      case "GET /auth/account":
        if (!dashboard.tokens.has(token)) {
          return send(401, { message: "You're signed out." })
        }

        if (connection && dashboard.renewsConnection) {
          sendConnection()
        }

        return send(200, {
          ...ALEX,
          connections: connection ? [{ host: "github.com", account: "alexkim", state: "connected" }] : []
        })
      case "DELETE /auth/terminal":
        dashboard.tokens.delete(token)

        return send(204)
      case "DELETE /auth/terminals":
        if (!dashboard.tokens.has(token)) {
          return send(401, { message: "You're signed out." })
        }

        dashboard.tokens.clear()

        return send(204)
      default: {
        if (!dashboard.tokens.has(token)) {
          return send(401, { message: "You're signed out." })
        }

        const [, path] = /^(?:\/projects\/shop)?(\/api\/.+)$/.exec(`${request.url}`) ?? []

        if (
          dashboard.source &&
          path &&
          !dashboard.answers.has(`${request.url}`) &&
          !dashboard.lists.has(`${request.url}`)
        ) {
          const { method = "GET" } = request
          const body = method === "GET" ? undefined : Buffer.concat(await request.toArray())

          const question = new Request(new URL(path, dashboard.address), {
            method,
            body,
            headers: { "content-type": "application/json" }
          })

          const answered = await handleReviewRequest(dashboard.source, question)

          return response
            .writeHead(answered.status, Object.fromEntries(answered.headers))
            .end(answered.status === 204 ? undefined : Buffer.from(await answered.arrayBuffer()))
        }

        const special = dashboard.answers.get(`${request.url}`)

        if (special) {
          const { status = 200, headers, body } = special

          return response
            .writeHead(status, { "content-type": "application/json", ...headers })
            .end(body instanceof Uint8Array ? body : JSON.stringify(body))
        }

        const list = dashboard.lists.get(`${request.url}`)

        return list ? send(200, list) : send(404, { message: "Nothing is here." })
      }
    }
  }

  const server = createServer((request, response) => void answer(request, response))
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve))
  onTestFinished(() => void server.close())
  const { port } = z.object({ port: z.number() }).parse(server.address())
  dashboard.address = `http://127.0.0.1:${port}`

  return dashboard
}

/** The store of a system, without touching the one of this computer. */
export function createKeyStore({ isMissing = false } = {}) {
  const saved = new Map<string, string>()

  const guard = async () => {
    if (isMissing) {
      throw new Error("There is no store.")
    }
  }

  const keys: KeyStore = {
    read: async (name) => {
      await guard()

      return saved.get(name) ?? null
    },
    save: async (name, key) => {
      await guard()
      saved.set(name, key)
    },
    remove: async (name) => {
      await guard()
      saved.delete(name)
    }
  }

  return { keys, saved }
}

/** Signs someone in, in a folder of a repository that has the project "Shop" in the dashboard. */
export async function prepareProject() {
  const computer = await prepareComputer()
  const dashboard = await openDashboard()
  const { keys } = createKeyStore()
  const signIn = { address: dashboard.address, token: "refracto_alex", endsAt: "2027-03-28T10:00:00.000Z" }
  dashboard.tokens.add(signIn.token)
  await saveSignIn(signIn, keys)
  const shop = { id: "shop", name: "Shop", folder: "packages/web" }

  dashboard.lists.set("/api/projects?repository=contoso%2Fshop&host=github.com", [
    { name: "Contoso", projects: [], teams: [{ projects: [shop] }, { projects: [shop] }] }
  ])

  const root = await createTemporaryFolder()
  initTestRepository(root)
  await runOrFail("git", ["remote", "add", "origin", "git@github.com:contoso/shop.git"], root)
  const folder = path.join(root, "packages", "web", "src")
  await mkdir(folder, { recursive: true })
  const cwd = vi.spyOn(process, "cwd").mockReturnValue(folder)
  onTestFinished(() => cwd.mockRestore())

  return { ...computer, dashboard, keys }
}

/** Gives the commands an empty folder for the sign-in, and reads what they print. */
export async function prepareComputer() {
  const folder = await mkdtemp(path.join(tmpdir(), "refracto-sign-in-"))
  onTestFinished(() => rm(folder, { recursive: true, force: true }))
  vi.stubEnv("XDG_CONFIG_HOME", folder)

  // On a build server, the output has colors, and no browser opens.
  for (const name of ["CI", "FORCE_COLOR", "SSH_CONNECTION"]) {
    vi.stubEnv(name, undefined)
  }

  vi.stubEnv("DISPLAY", ":0")
  onTestFinished(() => void vi.unstubAllEnvs())
  const write = vi.spyOn(process.stdout, "write").mockClear().mockReturnValue(true)
  onTestFinished(() => write.mockRestore())

  return {
    folder,
    file: path.join(folder, "refracto", "sign-in.json"),
    readOutput: () => stripVTControlCharacters(write.mock.calls.map(([text]) => String(text)).join("")),
    clearOutput: () => void write.mockClear()
  }
}
