import { createServer } from "node:http"
import { json } from "node:stream/consumers"
import { WorkflowControllerCreateRequest$outboundSchema as workflowSchema } from "@novu/api/models/operations/workflowcontrollercreate.js"
import { expect, it, onTestFinished } from "vite-plus/test"
import type { Message } from "./messenger.ts"
import { novuMessenger } from "./novuMessenger.ts"
import { novuWorkflows, workflowOf } from "./novuWorkflows.ts"

const MESSAGE: Message = {
  kind: "mention",
  by: { id: "user_ada", name: "Ada" },
  projectId: "shop",
  run: { id: "2026-01-07", title: "Buttons & links" },
  about: "Button primary",
  commentId: "comment-1"
}

const DATA = {
  kind: "mention",
  by: "user_ada",
  byName: "Ada",
  project: "shop",
  run: "2026-01-07",
  runTitle: "Buttons & links",
  about: "Button primary",
  comment: "comment-1"
}

/** Everything that Novu says about a notification. */
const toNotification = (id: string, data: Readonly<Record<string, string>>, isRead = false) => ({
  id,
  transactionId: "transaction",
  body: "Buttons & links",
  to: { id: "1", subscriberId: "user_bob" },
  isRead,
  isSeen: false,
  isArchived: false,
  isSnoozed: false,
  createdAt: "2026-01-07T12:00:00.000Z",
  channelType: "in_app",
  severity: "none",
  data
})

interface Asked {
  address: string
  key: string | undefined
  body: object | null
}

/** Stands in for Novu. It says the same to every request. */
async function startNovu<Answer>(status: number, answer: Answer) {
  const requests: Asked[] = []

  const server = createServer(async (request, response) => {
    const body = request.headers["content-type"] ? await json(request) : null
    const { method, url, headers } = request
    requests.push({
      address: `${method} ${url}`,
      key: headers.authorization,
      body: body instanceof Object ? body : null
    })
    response.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(answer))
  })

  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve))
  onTestFinished(() => void server.close())
  const address = server.address()

  if (!(address instanceof Object)) {
    throw new Error("The server has no port.")
  }

  return { requests, messenger: novuMessenger({ secretKey: "secret", server: `http://127.0.0.1:${address.port}` }) }
}

it("sends a message to many people, and nobody’s words or addresses", async () => {
  const { requests, messenger } = await startNovu(201, { acknowledged: true, status: "processed", transactionId: "1" })
  const people = Array.from({ length: 101 }, (_, index) => `user_${index}`)
  await messenger.send(people, MESSAGE)

  expect(requests).toMatchObject([
    { address: "POST /v1/events/trigger", key: "ApiKey secret", body: { name: "refracto-mention", payload: DATA } },
    { address: "POST /v1/events/trigger", body: { to: [{ subscriberId: "user_100" }] } }
  ])
})

it("shortens a title that is too long for Novu", async () => {
  const { requests, messenger } = await startNovu(201, { acknowledged: true, status: "processed", transactionId: "1" })
  await messenger.send(["user_bob"], { ...MESSAGE, run: { id: "1", title: "a".repeat(300) } })

  expect(requests[0]?.body).toMatchObject({ payload: { runTitle: `${"a".repeat(255)}…` } })
})

it("reads a page, without what isn’t complete", async () => {
  const { requests, messenger } = await startNovu(200, {
    data: [toNotification("1", DATA), toNotification("2", {}), toNotification("3", { ...DATA, comment: "" }, true)],
    hasMore: true,
    filter: {}
  })

  const kept = { ...MESSAGE, id: "1", createdAt: "2026-01-07T12:00:00.000Z", isUnread: true }

  expect(await messenger.list("user_bob", "0")).toEqual({
    messages: [kept, { ...kept, id: "3", isUnread: false, commentId: null }],
    next: "3"
  })
  expect(decodeURIComponent(requests[0]!.address)).toBe(
    'GET /v2/subscribers/user_bob/notifications?after=0&data={"app":"refracto"}&limit=20'
  )
})

it("lists what is new", async () => {
  const data = [toNotification("1", DATA), toNotification("2", {})]
  const { requests, messenger } = await startNovu(200, { data, hasMore: false, filter: {} })

  expect(await messenger.listUnread("user_bob", null)).toMatchObject({
    messages: [{ id: "1", projectId: "shop", isUnread: true }],
    next: null
  })
  expect(decodeURIComponent(requests[0]!.address)).toContain('?data={"app":"refracto"}&limit=100&read=false')
})

it("marks one as read, or all of Refracto’s", async () => {
  const one = await startNovu(200, toNotification("1", DATA, true))
  await one.messenger.markRead("user_bob", "1")
  expect(one.requests[0]?.address).toBe("PATCH /v2/subscribers/user_bob/notifications/1/read")

  const all = await startNovu(204, {})
  await all.messenger.markRead("user_bob", null)
  expect(all.requests).toMatchObject([
    { address: "POST /v2/subscribers/user_bob/notifications/read", body: { data: '{"app":"refracto"}' } }
  ])
})

it("has nothing for someone who never got a message", async () => {
  const problem = { statusCode: 404, timestamp: "", path: "", message: "Subscriber not found" }
  const { messenger } = await startNovu(404, problem)

  expect(await messenger.list("user_new", null)).toEqual({ messages: [], next: null })
  expect(await messenger.listUnread("user_new", null)).toEqual({ messages: [], next: null })
  await expect(messenger.markRead("user_new", null)).resolves.toBeUndefined()
})

it("rejects when Novu refuses the key", async () => {
  const { messenger } = await startNovu(401, { statusCode: 401, timestamp: "", path: "", message: "No such key" })

  await expect(messenger.listUnread("user_bob", null)).rejects.toThrow("No such key")
})

it("has a workflow for every kind, which Novu’s library accepts", () => {
  expect(novuWorkflows.map(({ workflowId }) => workflowId)).toContain(workflowOf("review"))
  expect(novuWorkflows).toMatchObject(
    novuWorkflows.map(() => ({ steps: [{ controlValues: { data: { app: "refracto" } } }] }))
  )

  for (const createWorkflowDto of novuWorkflows) {
    expect(workflowSchema.safeParse({ createWorkflowDto }).success).toBe(true)
  }
})
