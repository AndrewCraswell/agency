import { writeFile } from "node:fs/promises"
import path from "node:path"
import { expect, it } from "vite-plus/test"
import { localFolder } from "../adapters/localFolder.ts"
import { collect } from "../collect.ts"
import { writeBlob } from "../engine/blobs.ts"
import { createResult, createRun } from "../fixtures/results.ts"
import { createTemporaryFolder } from "../fixtures/temporaryFolder.ts"
import { hashBytes } from "../hash.ts"
import { sliceRun } from "../slicedRun.ts"
import { createSpool } from "../spool.ts"
import { collectImages, deleteParts, openParts, startPart } from "./partFiles.ts"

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
    requestedFiles: new Map([
      ["logo.svg", hashBytes("logo")],
      ["missing.svg", null]
    ]),
    externalAnswers: new Map([
      ["font", { url: "https://fonts.example/a.woff2", request: { "user-agent": "Chrome" }, hash: hashBytes("font") }]
    ]),
    stories: new Map([
      [
        "button--primary/default",
        {
          fingerprint: hashBytes("button"),
          image: approved,
          externalAnswers: ["font"],
          content: null,
          accessibility: { status: "off" as const }
        }
      ]
    ])
  } as const

  await part.save(sliceRun(run), ["button--primary/default"], captures)

  const other = localFolder(path.join(await createTemporaryFolder(), "images"))
  using cache = createSpool()
  const [opened] = await openParts(dataDir, cache)
  await collectImages(dataDir, other)

  expect(opened).toMatchObject({
    part: { index: 1, count: 2 },
    plan: { count: 1 },
    run: { ...run, results: [] },
    captures: { commit: captures.commit, rendererId: captures.rendererId }
  })

  for (const key of ["stories", "externalAnswers", "requestedFiles"] as const) {
    expect([...opened!.captures![key].entries()]).toEqual([...captures[key].entries()])
  }

  expect((await collect(opened!.readResults())).flat()).toEqual(run.results)
  // Whoever only saves the run doesn't need them, and they can be as large as the results.
  expect(await openParts(dataDir)).toMatchObject([{ captures: null }])
  expect(await other.read(drawn)).toEqual(Buffer.from("new"))
  expect(await other.read(approved)).toEqual(Buffer.from("approved"))
  // Nobody has to look at a story that matches.
  expect(await other.read(matching)).toBeNull()
  // The machine that captured keeps its images too.
  expect(await machine.read(drawn)).not.toBeNull()

  await deleteParts(dataDir)
  expect(await openParts(dataDir)).toEqual([])
})

it("passes references to a shared publisher without copying review files", async () => {
  const dataDir = await createTemporaryFolder()
  const store = localFolder(path.join(dataDir, "images"))
  const image = await writeBlob(store, bytes("snapshot"))

  const part = await startPart(
    dataDir,
    { index: 1, count: 1 },
    {
      ...store,
      sharedWithPublisher: true,
      read: async () => {
        throw new Error("Unexpected download")
      }
    }
  )

  const result = createResult({
    baseline: null,
    outcome: {
      status: "failed",
      image,
      content: null,
      reason: "play",
      message: "failed",
      pictureSize: { width: 310, height: 92 }
    }
  })

  await part.save(sliceRun(createRun([result])), [result.key], null)
  const [saved] = await openParts(dataDir)
  expect((await collect(saved!.readResults())).flat()).toEqual([result])
  const separate = localFolder(path.join(dataDir, "separate"))
  await collectImages(dataDir, separate)
  expect(await separate.read(image)).toBeNull()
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
  await part.save(sliceRun(createRun([])), [], null)

  const other = localFolder(path.join(await createTemporaryFolder(), "images"))
  await writeBlob(other, bytes("known"))
  await collectImages(dataDir, other)

  expect(await other.previews.read(added!)).toEqual(Buffer.from(preview))
  expect(await other.previews.read(page!)).toBeNull()
  expect(await other.previews.read(known!)).toBeNull()
})

it("measures only what a run saves, and not the plan of each machine", async () => {
  const dataDir = await createTemporaryFolder()
  const blobs = localFolder(path.join(dataDir, "images"))
  const removed = createResult({ baseline: null, outcome: { status: "removed" } })
  const run = createRun([removed, removed])

  for (const index of [1, 2]) {
    const part = await startPart(dataDir, { index, count: 2 }, blobs)
    await part.save(sliceRun(run), ["planned".repeat(1000)], null)
  }

  const { length } = JSON.stringify(run)

  expect(await openParts(dataDir)).toMatchObject([{ characters: length }, { characters: length }])
})

it("names the file and the value when it can't use a part", async () => {
  const dataDir = await createTemporaryFolder()
  const blobs = localFolder(path.join(dataDir, "images"))
  const part = await startPart(dataDir, { index: 1, count: 1 }, blobs)
  await part.save(sliceRun({ ...createRun([]), startedAt: "yesterday" }), [], null)

  await expect(openParts(dataDir)).rejects.toThrow(/part\.json[^]*run\.startedAt/)
})

it("doesn't let a damaged image take the name of a good one", async () => {
  const dataDir = await createTemporaryFolder()
  const blobs = localFolder(path.join(dataDir, "images"))
  const part = await startPart(dataDir, { index: 1, count: 1 }, blobs)
  await part.save(sliceRun(createRun([])), [], null)
  const name = hashBytes("good")
  await writeFile(path.join(dataDir, "parts", "1-of-1", `${name}.png`), "damaged")
  await collectImages(dataDir, blobs)

  expect(await blobs.read(name)).toBeNull()
})
