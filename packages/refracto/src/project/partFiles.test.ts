import { writeFile } from "node:fs/promises"
import path from "node:path"
import { expect, it } from "vite-plus/test"
import { localFolder } from "../adapters/localFolder.ts"
import { writeBlob } from "../engine/blobs.ts"
import { createResult, createRun } from "../fixtures/results.ts"
import { createTemporaryFolder } from "../fixtures/temporaryFolder.ts"
import { hashBytes } from "../hash.ts"
import { collectParts, deleteParts, measureResults, startPart } from "./partFiles.ts"

const bytes = (text: string) => new TextEncoder().encode(text)

it("carries the results, the new images, and the approved ones to compare them with", async () => {
  const dataDir = await createTemporaryFolder()
  const machine = localFolder(path.join(dataDir, "images"))
  const approved = await writeBlob(machine, bytes("approved"))
  const matching = await writeBlob(machine, bytes("matching"))
  const part = await startPart(dataDir, { index: 1, count: 2 }, machine)
  const drawn = await writeBlob(part.blobs, bytes("new"))
  await writeBlob(part.blobs, bytes("approved"))
  const outcome = { status: "failed", reason: "play", message: "No button", image: drawn, content: null } as const

  const run = createRun([
    createResult({ baseline: { image: approved, violations: {} }, outcome }),
    createResult({
      key: "card--default/default",
      storyId: "card--default",
      baseline: { image: matching, violations: {} },
      outcome: {
        status: "captured",
        visual: { status: "unchanged", image: matching, unstable: false },
        accessibility: { status: "off" },
        content: null
      }
    })
  ])

  const captures = {
    commit: "abc",
    settings: "settings",
    environment: run.environment,
    rendererId: "image-1",
    shared: hashBytes("shared"),
    requestedFiles: { "logo.svg": hashBytes("logo"), "missing.svg": null },
    externalAnswers: {
      font: { url: "https://fonts.example/a.woff2", request: { "user-agent": "Chrome" }, hash: hashBytes("font") }
    },
    stories: {
      "button--primary/default": {
        fingerprint: hashBytes("button"),
        image: approved,
        externalAnswers: ["font"],
        content: null,
        accessibility: { status: "off" }
      }
    }
  } as const

  await part.save(run, ["button--primary/default"], captures)

  const other = localFolder(path.join(await createTemporaryFolder(), "images"))
  const parts = await collectParts(dataDir, other)

  expect(parts).toEqual([{ part: { index: 1, count: 2 }, plannedKeys: ["button--primary/default"], run, captures }])
  expect(await other.read(drawn)).toEqual(Buffer.from("new"))
  expect(await other.read(approved)).toEqual(Buffer.from("approved"))
  // Nobody has to look at a story that matches.
  expect(await other.read(matching)).toBeNull()
  // The machine that captured keeps its images too.
  expect(await machine.read(drawn)).not.toBeNull()

  await deleteParts(dataDir)
  expect(await collectParts(dataDir, other)).toEqual([])
})

it("carries the small copies of new images, but doesn't trust any other", async () => {
  const dataDir = await createTemporaryFolder()
  const part = await startPart(dataDir, { index: 1, count: 1 }, localFolder(path.join(dataDir, "images")))
  const preview = bytes("RIFF....WEBP")

  const [added, page, known] = await Promise.all(
    ["added", "page", "known"].map((image) => writeBlob(part.blobs, bytes(image)))
  )

  await part.blobs.previews?.write(added!, preview)
  await part.blobs.previews?.write(page!, bytes("<script>alert(1)</script>"))
  await part.blobs.previews?.write(known!, preview)
  await part.save(createRun([]), [], null)

  const other = localFolder(path.join(await createTemporaryFolder(), "images"))
  await writeBlob(other, bytes("known"))
  await collectParts(dataDir, other)

  expect(await other.previews.read(added!)).toEqual(Buffer.from(preview))
  expect(await other.previews.read(page!)).toBeNull()
  expect(await other.previews.read(known!)).toBeNull()
})

it("measures only what a run saves, and not the plan of each machine", async () => {
  const dataDir = await createTemporaryFolder()
  const blobs = localFolder(path.join(dataDir, "images"))
  const title = "x".repeat(100_000)
  const run = createRun([createResult({ title, baseline: null, outcome: { status: "removed" } })])

  for (const index of [1, 2]) {
    const part = await startPart(dataDir, { index, count: 2 }, blobs)
    await part.save(run, ["planned".repeat(100_000)], null)
  }

  expect(await measureResults(dataDir)).toBe(2 * JSON.stringify(run).length * 2)
})

it("names the file and the value when it can't use a part", async () => {
  const dataDir = await createTemporaryFolder()
  const blobs = localFolder(path.join(dataDir, "images"))
  const part = await startPart(dataDir, { index: 1, count: 1 }, blobs)
  await part.save({ ...createRun([]), startedAt: "yesterday" }, [], null)

  await expect(collectParts(dataDir, blobs)).rejects.toThrow(/part\.json[^]*run\.startedAt/)
})

it("doesn't let a damaged image take the name of a good one", async () => {
  const dataDir = await createTemporaryFolder()
  const blobs = localFolder(path.join(dataDir, "images"))
  const part = await startPart(dataDir, { index: 1, count: 1 }, blobs)
  await part.save(createRun([]), [], null)
  const name = hashBytes("good")
  await writeFile(path.join(dataDir, "parts", "1-of-1", `${name}.png`), "damaged")
  await collectParts(dataDir, blobs)

  expect(await blobs.read(name)).toBeNull()
})
