import { writeFile } from "node:fs/promises"
import path from "node:path"
import { imagesIn } from "@better-apps/refracto/adapters/objectStorage"
import type { RunRecord } from "@better-apps/refracto/contracts/runRecord"
import { memoryObjects } from "@better-apps/refracto/fixtures/memoryObjects"
import { memoryRecords } from "@better-apps/refracto/fixtures/memoryRecords"
import { createResult, createRun } from "@better-apps/refracto/fixtures/results"
import { hashBytes } from "@better-apps/refracto/hash"
import { createLocalSource } from "@better-apps/refracto/review/local/createLocalSource"
import { PNG } from "pngjs"
import { describe, expect, it } from "vite-plus/test"
import { prepareProject } from "../fixtures/dashboard.ts"
import { memoryComments } from "../fixtures/memoryComments.ts"
import {
  addComment,
  deleteComment,
  editComment,
  listComments,
  reactToComment,
  replyToComment,
  updateComments
} from "./comments.ts"

const picture = PNG.sync.write(new PNG({ width: 200, height: 100 }))
const image = hashBytes(picture)
const alex = { id: "alex@contoso.com", name: "Alex Kim", email: "alex@contoso.com" }
const lydia = { id: "lydia", name: "Lydia Bauer", email: null }

const createChange = (storyId: string, mode: string) =>
  createResult({
    key: `${storyId}/${mode}`,
    storyId,
    mode,
    outcome: {
      status: "captured",
      content: null,
      visual: { status: "new", image, previous: null },
      accessibility: { status: "off" }
    }
  })

const buttons: RunRecord = {
  ...createRun([createChange("button--primary", "light"), createChange("button--primary", "dark")]),
  id: "2026-03-02T10-00-00-5123-1Z",
  startedAt: "2026-03-02T10:00:00Z",
  branch: "buttons",
  title: "New buttons",
  pullRequest: { number: 142, url: "https://github.com/contoso/shop/pull/142", title: "New buttons" },
  pictureSizes: { [image]: [200, 100] }
}

const here = { run: "142" }

async function prepare() {
  const { dashboard, keys, folder, readOutput, clearOutput } = await prepareProject()
  const records = memoryRecords()
  await records.saveRun(buttons)
  const comments = memoryComments(alex, new Date(buttons.startedAt))

  const source = createLocalSource({
    project: "shop",
    projectDir: ".",
    configFile: null,
    blobs: imagesIn(memoryObjects()),
    records,
    readCheckout: async ({ branch, commit }) => ({ branch, commit }),
    me: alex,
    findStorybook: async () => ({ state: "missing" }),
    comments
  })

  dashboard.source = {
    ...source,
    findPeople: async (text) => ({
      people: [lydia, { ...lydia, id: "mona", name: "Mona Kane", email: "mona@contoso.com" }]
        .filter(({ name, email }) => `${name} ${email}`.toLowerCase().includes(text.toLowerCase()))
        // Like the dashboard, it only sends the first ones.
        .slice(0, 1)
        .map((person) => ({ ...person, job: null, group: null, owns: null, components: [], canOpenProject: true })),
      groups: [{ id: "design", name: "Design", memberCount: 3 }].filter(({ name }) => name.includes(text)),
      count: 2
    })
  }

  const read = async (command: () => Promise<void>) => {
    clearOutput()
    await command()

    return readOutput()
  }

  return {
    folder,
    comments,
    parts: { keys, now: () => new Date("2026-03-02T12:00:00Z") },
    read,
    readJson: async (command: () => Promise<void>) => JSON.parse(await read(command)),
    listChanges: () => dashboard.requests.filter((name) => /^(POST|PATCH) \/projects/.test(name))
  }
}

describe("reading", () => {
  it("lists what is open, and says who wrote it and where", async () => {
    const { comments, parts, read } = await prepare()
    const place = { changeId: "button--primary", shotId: "dark", x: 0.12, y: 0.16, area: null, part: "Label" }
    comments.say(lydia, "The label is too close.\nSee the border.", { place, isBlocking: true })
    comments.say(alex, "Done here.", { resolved: { by: lydia, resolvedAt: "2026-03-02T11:00:00Z" } })
    comments.say(alex, "Nice!")

    const text = await read(() => listComments({}, parts))
    expect(text).toMatch(/button--primary {2}dark {2}at 24,16 {2}Label +Blocks approval/)
    expect(text).toMatch(/1 +Lydia Bauer {2}New {2}1 hour ago\n +The label is too close\.\n +See the border\./)
    expect(text).toMatch(/The whole run\n3 +Alex Kim/)
    expect(text).not.toContain("Done here.")
    expect(text).toContain("1 resolved comment left out.")
    expect(text).toContain(`refracto comments reply 1 "<text>" --run ${buttons.id}`)

    expect(await read(() => listComments({ all: true }, parts))).toMatch(/Resolved by Lydia Bauer\n2 +Alex Kim/)
  })

  it("tells a script everything", async () => {
    const { comments, parts, readJson } = await prepare()

    const place = {
      changeId: "button--primary",
      shotId: "dark",
      x: 0.1,
      y: 0.1,
      area: [0.1, 0.1, 0.5, 0.2],
      part: null
    }

    comments.say(lydia, "Too close.", { place: { ...place, area: [0.1, 0.1, 0.5, 0.2] } })

    expect(await readJson(() => listComments({ json: true, run: "142" }, parts))).toEqual({
      run: {
        id: buttons.id,
        state: "review",
        pullRequest: buttons.pullRequest,
        replacedBy: null,
        address: expect.stringContaining(`/projects/shop/runs/${buttons.id}`)
      },
      comments: [
        {
          number: 1,
          id: "comment-1",
          story: "button--primary",
          mode: "dark",
          at: [20, 10, 100, 20],
          part: null,
          blocking: false,
          unread: true,
          outdated: false,
          resolved: null,
          verdict: null,
          messages: [
            {
              number: "1",
              id: "message-1",
              author: "Lydia Bauer",
              createdAt: "2026-03-02T10:01:00.000Z",
              text: "Too close.",
              pictures: [],
              reactions: [],
              new: true,
              edited: false,
              deleted: false
            }
          ]
        }
      ]
    })
  })

  it("says what to do when nobody has said anything", async () => {
    const { parts, read } = await prepare()
    const text = await read(() => listComments({}, parts))

    expect(text).toContain("No comments yet.")
    expect(text).toContain(`refracto comments add "<text>" --run ${buttons.id}`)
  })

  it("keeps signs that control the terminal out of what others wrote", async () => {
    const { comments, parts, read } = await prepare()
    comments.say({ ...lydia, name: "Lydia\u0007" }, "Look\u001B[2J\u0008 here")

    const text = await read(() => listComments({}, parts))
    expect(text).toContain("Look here")
    expect(text).not.toContain("\u0007")
    expect(text).not.toContain("\u0008")
  })
})

describe("writing", () => {
  it("comments on the run, a story, a spot, and an area", async () => {
    const { parts, read, readJson } = await prepare()

    expect(await read(() => addComment("Hello", here, parts))).toMatch(/Added a comment\n\nThe whole run\n1 +Alex Kim/)

    const about = async (story: string, at?: string) =>
      (await readJson(() => addComment("Look", { ...here, story, at, json: true }, parts))).comments[0]

    expect(await about("button--primary")).toMatchObject({
      number: 2,
      story: "button--primary",
      mode: "light",
      at: null
    })
    expect(await about("button--primary/dark", "24,16")).toMatchObject({ mode: "dark", at: [24, 16] })
    expect(await about("button--primary/dark", "24,16,100,40")).toMatchObject({ at: [24, 16, 100, 40] })
  })

  it("mentions people and teams, and adds a picture", async () => {
    const { comments, folder, parts, read } = await prepare()
    const file = path.join(folder, "shot.png")
    await writeFile(file, picture)
    const flags = { ...here, mention: "mona@contoso.com, Design", picture: file, block: true }

    const text = await read(() => addComment("What do you think, @Design?", flags, parts))
    expect(text).toContain("Added a comment that blocks approval")
    expect(text).toContain("@Mona Kane What do you think, @Design?")
    expect(text).toContain("1 picture")

    const [saved] = await comments.list({
      record: buttons,
      notes: [],
      findShot: async () => null,
      nameStory: async () => null
    })

    expect(saved).toMatchObject({
      isBlocking: true,
      messages: [
        {
          mentions: [
            { id: "mona", name: "Mona Kane", memberCount: null },
            { id: "design", name: "Design", memberCount: 3 }
          ],
          pictures: [{ width: 200, height: 100 }]
        }
      ]
    })
  })

  it("answers, edits, deletes, and brings back", async () => {
    const { comments, parts, read } = await prepare()
    comments.say(lydia, "Why?", { resolved: { by: lydia, resolvedAt: "2026-03-02T11:00:00Z" } })

    expect(await read(() => replyToComment("1", "Becuase.", here, parts))).toMatch(
      /Answered, and opened the comment again[^]+1\.1 +Alex Kim/
    )
    expect(await read(() => editComment("1.1", "Because.", here, parts))).toMatch(/ago, edited\n +Because\./)

    const deleted = await read(() => deleteComment("1.1", here, parts))
    expect(deleted).not.toMatch(/1\.1|Because/)
    expect(deleted).toContain(`refracto comments delete comment-1/message-2 --undo --run ${buttons.id}`)
    expect(deleted).toContain("You can bring it back for 10 minutes.")
    expect(await read(() => deleteComment("comment-1/message-2", { ...here, undo: true }, parts))).toContain("Because.")

    await expect(editComment("1", "No.", here, parts)).rejects.toMatchObject({
      code: "decisionRefused",
      message: "Only the person who wrote a comment can change it."
    })
  })

  it("keeps the place of a deleted comment that has an answer", async () => {
    const { parts, read } = await prepare()
    await addComment("Why?", here, parts)
    await replyToComment("1", "Never mind.", here, parts)

    expect(await read(() => deleteComment("1", here, parts))).toMatch(/1 .+\n +Deleted\n1\.1 .+\n +Never mind\./)
  })

  it("moves a comment, and reacts to one", async () => {
    const { parts, read, readJson } = await prepare()
    await addComment("Here", { ...here, story: "button--primary/dark", at: "24,16" }, parts)

    const moved = await readJson(() => editComment("1", undefined, { ...here, at: "40,20", json: true }, parts))
    expect(moved.comments).toMatchObject([{ at: [40, 20], messages: [{ text: "Here", edited: false }] }])
    expect(await read(() => reactToComment("1", "👍", here, parts))).toMatch(/Reacted with 👍[^]+👍 1/)
    expect(await read(() => reactToComment("1", "👍", { ...here, off: true }, parts))).not.toContain("👍 1")
  })

  it("resolves several at once, by number or ID", async () => {
    const { comments, parts, read } = await prepare()
    comments.say(lydia, "One")
    comments.say(lydia, "Two")
    const resolve = { ...here, title: (count: string) => `Resolved ${count}`, update: { isResolved: true } }

    const text = await read(() => updateComments(["1", "comment-2", "1"], resolve, parts))
    expect(text).toContain("Resolved 2 comments")
    expect(text).toMatch(/Resolved by Alex Kim[^]+Resolved by Alex Kim/)
    expect(await read(() => listComments(here, parts))).toContain("No open comments.")
  })

  it.each([
    { why: "no run", write: { run: undefined }, code: "invalidOption", message: "Add --run" },
    { why: "a spot without a story", write: { at: "1,1" }, code: "invalidOption", message: "--at needs --story" },
    { why: "another story", write: { story: "card" }, code: "storyNotFound", message: "no story named card" },
    {
      why: "half a spot",
      write: { story: "button--primary", at: "24" },
      code: "invalidOption",
      message: "such as 24,16"
    },
    {
      why: "a spot outside",
      write: { story: "button--primary", at: "201,1" },
      code: "invalidOption",
      message: "200 pixels wide"
    },
    {
      why: "someone unknown",
      write: { mention: "Nobody" },
      code: "personNotFound",
      message: "Nobody is called Nobody"
    },
    { why: "a missing picture", write: { picture: "none.png" }, code: "invalidOption", message: "no file at none.png" }
  ])("saves nothing with $why", async ({ write, code, message }) => {
    const { parts, listChanges } = await prepare()

    await expect(addComment("Hello", { ...here, ...write }, parts)).rejects.toMatchObject({
      code,
      message: expect.stringContaining(message)
    })
    expect(listChanges()).toEqual([])
  })

  it("saves nothing when one of the numbers is wrong", async () => {
    const { comments, parts, listChanges } = await prepare()
    comments.say(lydia, "One")
    const resolve = { ...here, title: (count: string) => count, update: { isResolved: true } }

    for (const names of [["1", "2"], ["1.1"], ["x"]]) {
      await expect(updateComments(names, resolve, parts)).rejects.toMatchObject({
        code: "commentNotFound",
        next: `refracto comments --all --run ${buttons.id}`
      })
    }

    await expect(updateComments([], resolve, parts)).rejects.toMatchObject({ code: "namesNeeded" })
    expect(listChanges()).toEqual([])
  })
})
