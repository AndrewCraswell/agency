import { writeFile } from "node:fs/promises"
import path from "node:path"
import { expect, it } from "vitest"
import { localFolder } from "../adapters/localFolder.ts"
import { hashBytes, writeBlob } from "../engine/blobs.ts"
import { createResult, createRun } from "../fixtures/results.ts"
import { createTemporaryFolder } from "../fixtures/temporaryFolder.ts"
import { collectParts, deleteParts, startPart } from "./partFiles.ts"

const bytes = (text: string) => new TextEncoder().encode(text)

it("carries the results and only the new images to the machine that joins the parts", async () => {
  const dataDir = await createTemporaryFolder()
  const machine = localFolder(path.join(dataDir, "images"))
  const approved = await writeBlob(machine, bytes("approved"))
  const part = await startPart(dataDir, { index: 1, count: 2 }, machine)
  const drawn = await writeBlob(part.blobs, bytes("new"))
  await writeBlob(part.blobs, bytes("approved"))
  const outcome = { status: "failed", reason: "play", message: "No button", image: drawn, content: null } as const
  const run = createRun([createResult({ baseline: { image: approved, violations: {} }, outcome })])
  await part.save(run, ["button--primary/default"])

  const other = localFolder(path.join(await createTemporaryFolder(), "images"))
  const parts = await collectParts(dataDir, other)

  expect(parts).toEqual([{ part: { index: 1, count: 2 }, plannedKeys: ["button--primary/default"], run }])
  expect(await other.read(drawn)).toEqual(Buffer.from("new"))
  expect(await other.read(approved)).toBeNull()
  // The machine that captured keeps its images too.
  expect(await machine.read(drawn)).not.toBeNull()

  await deleteParts(dataDir)
  expect(await collectParts(dataDir, other)).toEqual([])
})

it("carries small copies too, but no file that only looks like one", async () => {
  const dataDir = await createTemporaryFolder()
  const part = await startPart(dataDir, { index: 1, count: 1 }, localFolder(path.join(dataDir, "images")))
  const preview = bytes("RIFF....WEBP")
  await part.blobs.previews?.write(hashBytes("wide"), preview)
  await part.blobs.previews?.write(hashBytes("page"), bytes("<script>alert(1)</script>"))
  await part.save(createRun([]), [])

  const other = localFolder(path.join(await createTemporaryFolder(), "images"))
  await collectParts(dataDir, other)

  expect(await other.previews.read(hashBytes("wide"))).toEqual(Buffer.from(preview))
  expect(await other.previews.read(hashBytes("page"))).toBeNull()
})

it("names the file and the value when it can't use a part", async () => {
  const dataDir = await createTemporaryFolder()
  const blobs = localFolder(path.join(dataDir, "images"))
  const part = await startPart(dataDir, { index: 1, count: 1 }, blobs)
  await part.save({ ...createRun([]), startedAt: "yesterday" }, [])

  await expect(collectParts(dataDir, blobs)).rejects.toThrow(/part\.json[^]*run\.startedAt/)
})

it("doesn't let a damaged image take the name of a good one", async () => {
  const dataDir = await createTemporaryFolder()
  const blobs = localFolder(path.join(dataDir, "images"))
  const part = await startPart(dataDir, { index: 1, count: 1 }, blobs)
  await part.save(createRun([]), [])
  const name = hashBytes("good")
  await writeFile(path.join(dataDir, "parts", "1-of-1", `${name}.png`), "damaged")
  await collectParts(dataDir, blobs)

  expect(await blobs.read(name)).toBeNull()
})
