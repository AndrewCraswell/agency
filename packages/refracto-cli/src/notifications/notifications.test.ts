import type { Notice } from "@better-apps/refracto/review/model"
import type { StreamedSource } from "@better-apps/refracto/review/streamedSource"
import { expect, it, vi } from "vite-plus/test"
import { prepareProject } from "../fixtures/dashboard.ts"
import { createOrganization } from "../fixtures/organization.ts"
import type { openAddress } from "../openExternally.ts"
import { listNotifications, openNotification, readThem } from "./notifications.ts"

const PER_PAGE = 20

const createNotice = (notice: Partial<Notice> = {}): Notice => ({
  id: "66b3f0c2a1d4e5f6a73f2a1c",
  kind: "mention",
  by: { id: "kat", name: "Kat Larsson", email: null },
  createdAt: "2026-03-02T11:56:00Z",
  isUnread: true,
  project: { id: "shop", name: "Shop", isOpen: false },
  run: { id: "2026-03-02T10-00-00-5123-1Z", title: "New buttons" },
  conversation: {
    id: "01KDWPVNG0",
    place: { changeId: "button--primary", shotId: "dark", x: 0, y: 0, area: null, part: null }
  },
  about: "Button primary",
  text: "Is blue right here,\n@Alex Kim?",
  ...notice
})

const review = createNotice({
  id: "66b3f0c2a1d4e5f6a7000002",
  kind: "review",
  by: { id: "mona", name: "Mona Kane", email: null },
  createdAt: "2026-03-01T10:00:00Z",
  isUnread: false,
  project: { id: "mail", name: "Mail", isOpen: false },
  run: { id: "7", title: "Keep focus" },
  conversation: null,
  about: "3 stories",
  text: "Keep focus"
})

async function prepare(...notices: readonly Notice[]) {
  const { dashboard, keys, readOutput, clearOutput } = await prepareProject()
  const read: (string | null)[] = []
  const openBrowser = vi.fn<typeof openAddress>()

  const source: StreamedSource = {
    ...createOrganization().source,
    async listNotices(after) {
      const start = Number(after)
      const end = start + PER_PAGE

      return { notices: notices.slice(start, end), next: end < notices.length ? String(end) : null }
    },
    countUnreadNotices: async () => notices.filter(({ isUnread }) => isUnread).length,
    async markNoticesRead(id) {
      read.push(id)
    }
  }

  dashboard.source = source

  const readText = async (command: () => Promise<void>) => {
    clearOutput()
    await command()

    return readOutput()
  }

  const parts = { keys, now: () => new Date("2026-03-02T12:00:00Z"), openBrowser }

  return { dashboard, openBrowser, parts, read, readText }
}

it("lists what is new in every project", async () => {
  const { dashboard, parts, readText } = await prepare(createNotice(), review)

  const text = await readText(() => listNotifications({}, parts))

  expect(text).toMatch(/Notifications +1 new/)
  expect(text).toMatch(/3f2a1c {2}Kat Larsson mentioned you {2}New +4 minutes ago/)
  expect(text).toContain("Is blue right here, @Alex Kim?\n")
  expect(text).toMatch(/000002 {2}Mona Kane asked you to review +1 day ago/)
  expect(text).toMatch(/3 stories {2}Mail/)
  expect(text).toMatch(/refracto notifications open 3f2a1c +Answer in the browser/)
  expect(text).toContain("refracto notifications read --all")
  expect(text).not.toContain("--limit")

  const answer: unknown = JSON.parse(await readText(() => listNotifications({ json: true }, parts)))

  expect(answer).toMatchObject({
    unread: 1,
    hasMore: false,
    notifications: [
      {
        id: "66b3f0c2a1d4e5f6a73f2a1c",
        kind: "mention",
        by: "Kat Larsson",
        unread: true,
        project: { id: "shop", name: "Shop" },
        comment: "01KDWPVNG0",
        story: "button--primary",
        text: "Is blue right here,\n@Alex Kim?",
        address: `${dashboard.address}/projects/shop/runs/2026-03-02T10-00-00-5123-1Z/button--primary?mode=dark&comments=open&comment=01KDWPVNG0`
      },
      { comment: null, story: null, address: `${dashboard.address}/projects/mail/runs/7` }
    ]
  })
})

it("lists as many as someone wants, and says when there are older ones", async () => {
  const many = Array.from({ length: 45 }, (_, index) => createNotice({ id: `notice-${1000 + index}` }))
  const { parts, readText } = await prepare(...many)
  const count = (text: string) => text.split("mentioned you").length - 1

  const text = await readText(() => listNotifications({}, parts))
  expect(count(text)).toBe(10)
  expect(text).toMatch(/refracto notifications --limit 20 +See older ones/)

  expect(count(await readText(() => listNotifications({ limit: 30 }, parts)))).toBe(30)

  const all = await readText(() => listNotifications({ limit: 45 }, parts))
  expect(count(all)).toBe(45)
  expect(all).not.toContain("--limit")
})

it("says when nothing is there, and when someone deleted what they said", async () => {
  const nothing = await prepare()
  expect(await nothing.readText(() => listNotifications({}, nothing.parts))).toContain("You're all caught up.")

  const deleted = await prepare(createNotice({ text: null }))
  expect(await deleted.readText(() => listNotifications({}, deleted.parts))).toMatch(/\n +Deleted\n/)
})

it("keeps what other people wrote from controlling the terminal", async () => {
  const { parts, readText } = await prepare(
    createNotice({ text: "Look\u001B[2J\u0007 here", about: "Button\u001B[1A" })
  )

  const text = await readText(() => listNotifications({}, parts))

  expect(text).toContain("Look here")
  expect(text).not.toContain("\u0007")
  expect(text).not.toContain("[2J")
  expect(text).not.toContain("[1A")
})

it("marks some of them as read, or all", async () => {
  const { parts, read, readText } = await prepare(createNotice(), review)

  await expect(readThem([], {}, parts)).rejects.toMatchObject({ code: "namesNeeded" })
  await expect(readThem(["3f2a1c"], { all: true }, parts)).rejects.toMatchObject({ code: "namesNeeded" })
  await expect(readThem(["3f2a1c", "ffffff"], {}, parts)).rejects.toMatchObject({ code: "notificationNotFound" })
  expect(read).toEqual([])

  const text = await readText(() => readThem(["3f2a1c", "3f2a1c", review.id], {}, parts))
  expect(text).toContain("Marked 2 notifications as read")
  expect(text).toContain("Kat Larsson mentioned you")
  expect(read).toEqual([createNotice().id, review.id])

  expect(await readText(() => readThem([], { all: true }, parts))).toContain("Marked everything as read")
  expect(read.at(-1)).toBeNull()
  expect(JSON.parse(await readText(() => readThem([], { all: true, json: true }, parts)))).toEqual({ read: "all" })
})

it("finds an older one, and refuses a name that two of them have", async () => {
  const many = Array.from({ length: 45 }, (_, index) => createNotice({ id: `notice-${1000 + index}` }))
  const { parts, read } = await prepare(createNotice({ id: "a-abcdef" }), createNotice({ id: "b-abcdef" }), ...many)

  await readThem(["e-1044"], {}, parts)
  expect(read).toEqual(["notice-1044"])
  await expect(readThem(["abcdef"], {}, parts)).rejects.toThrow("Two notifications end with abcdef")
})

it("notices that an older one has the same name, unless someone gives the whole ID", async () => {
  const many = Array.from({ length: 45 }, (_, index) => createNotice({ id: `notice-${1000 + index}` }))

  const { dashboard, parts, read } = await prepare(
    createNotice({ id: "a-abcdef" }),
    ...many,
    createNotice({ id: "b-abcdef" })
  )

  const listNotices = vi.spyOn(dashboard.source!, "listNotices")

  await expect(readThem(["abcdef"], {}, parts)).rejects.toThrow("Two notifications end with abcdef")
  expect(read).toEqual([])

  listNotices.mockClear()
  await readThem(["a-abcdef"], {}, parts)
  expect(read).toEqual(["a-abcdef"])
  expect(listNotices).toHaveBeenCalledTimes(1)
})

it("doesn’t look further than the list can show", async () => {
  const many = Array.from({ length: 300 }, (_, index) => createNotice({ id: `notice-${1000 + index}` }))
  const { dashboard, parts, read } = await prepare(...many)
  const listNotices = vi.spyOn(dashboard.source!, "listNotices")

  await readThem(["e-1000"], {}, parts)
  expect(read).toEqual(["notice-1000"])
  expect(listNotices).toHaveBeenCalledTimes(10)
})

it("opens what one is about, and marks it as read", async () => {
  const { dashboard, openBrowser, parts, read, readText } = await prepare(createNotice(), review)
  const address = `${dashboard.address}/projects/mail/runs/7`

  expect(await readText(() => openNotification("000002", {}, parts))).toContain(address)
  expect(openBrowser).toHaveBeenCalledWith(address, expect.any(Function))
  expect(read).toEqual([review.id])

  const answer = await readText(() => openNotification("000002", { browser: false, json: true }, parts))
  expect(JSON.parse(answer)).toEqual({ address })
  expect(openBrowser).toHaveBeenCalledTimes(1)
})

it("says when the dashboard has no notifications", async () => {
  const { dashboard, parts } = await prepare()
  dashboard.source = createOrganization().source

  await expect(listNotifications({}, parts)).rejects.toThrow("Notifications aren’t available yet")
})
