import { writeFile } from "node:fs/promises"
import path from "node:path"
import { expect, it } from "vitest"
import { localFolder } from "../adapters/localFolder.ts"
import type { StoryResult } from "../contracts/runRecord.ts"
import { hashBytes, writeBlob } from "../engine/blobs.ts"
import { contrast, createResult, createRun } from "../fixtures/results.ts"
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
  const run = createRun([createResult()])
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

it("refuses a part that approves itself, or that has a link that could run code", async () => {
  const collect = async (result: StoryResult) => {
    const dataDir = await createTemporaryFolder()
    const blobs = localFolder(path.join(dataDir, "images"))
    const part = await startPart(dataDir, { index: 1, count: 1 }, blobs)
    await part.save(createRun([result]), [])

    return collectParts(dataDir, blobs)
  }
  const violation = { ...contrast, helpUrl: "javascript:alert(1)", isNew: true }
  const outcome = {
    status: "captured",
    visual: { status: "unchanged", image: "old", unstable: false },
    accessibility: { status: "checked", reused: false, strict: false, violations: [violation] },
    content: null
  } as const

  await expect(collect(createResult({ outcome }))).rejects.toThrow("helpUrl")
  await expect(collect(createResult({ decisions: { image: "accepted", violations: null } }))).rejects.toThrow("image")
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
