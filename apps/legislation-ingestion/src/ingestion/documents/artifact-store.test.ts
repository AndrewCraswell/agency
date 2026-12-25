import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, describe, expect, it } from "vite-plus/test"
import {
  ArtifactNotFoundError,
  artifactPath,
  isExistingBlobError,
  isMissingArtifactError,
  LocalArtifactStore
} from "./artifact-store.js"

const directories: string[] = []

afterEach(async () => {
  await Promise.all(directories.splice(0).map((directory) => rm(directory, { force: true, recursive: true })))
})

describe("local artifact storage", () => {
  it("stores deterministic immutable artifacts inside its app boundary", async () => {
    const root = await mkdtemp(join(tmpdir(), "legislation-artifacts-"))
    directories.push(root)
    const store = new LocalArtifactStore(root)
    const path = artifactPath("govinfo", "bill:us:119:hr:1:document:ih", "a".repeat(64), "https://example.test/ih.xml")
    await store.put(path, new TextEncoder().encode("first"))
    await store.put(path, new TextEncoder().encode("second"))

    await expect(store.exists(path)).resolves.toBe(true)
    await expect(readFile(join(root, path), "utf8")).resolves.toBe("first")
    await expect(store.put("../outside", new Uint8Array())).rejects.toThrow("escapes")
  })

  it("recognizes Azure conditional-write conflicts used for immutable artifacts", () => {
    expect(isExistingBlobError({ statusCode: 409 })).toBe(true)
    expect(isExistingBlobError({ statusCode: 412 })).toBe(true)
    expect(isExistingBlobError({ statusCode: 500 })).toBe(false)
    expect(isExistingBlobError(new Error("network failure"))).toBe(false)
  })

  it("turns missing local artifacts into a diagnostic typed error", async () => {
    const root = await mkdtemp(join(tmpdir(), "legislation-artifacts-"))
    directories.push(root)
    const store = new LocalArtifactStore(root)

    await expect(store.read("documents/missing/source.pdf")).rejects.toMatchObject({
      message: "Stored document artifact was not found: documents/missing/source.pdf",
      name: "ArtifactNotFoundError",
      path: "documents/missing/source.pdf"
    } satisfies Partial<ArtifactNotFoundError>)
    expect(isMissingArtifactError({ statusCode: 404 })).toBe(true)
    expect(isMissingArtifactError({ code: "ENOENT" })).toBe(true)
    expect(isMissingArtifactError({ statusCode: 500 })).toBe(false)
  })

  it("streams immutable files between scratch space and the durable store", async () => {
    const root = await mkdtemp(join(tmpdir(), "legislation-artifacts-"))
    const scratch = await mkdtemp(join(tmpdir(), "legislation-artifact-scratch-"))
    directories.push(root, scratch)
    const source = join(scratch, "source.xml")
    const restored = join(scratch, "restored", "source.xml")
    await writeFile(source, "large-source-without-buffering")
    const store = new LocalArtifactStore(root)

    await expect(store.putFile("regulations/source/hash.xml", source)).resolves.toBe(true)
    await expect(store.putFile("regulations/source/hash.xml", source)).resolves.toBe(false)
    await expect(store.readToFile("regulations/source/hash.xml", restored)).resolves.toBeUndefined()
    await expect(readFile(restored, "utf8")).resolves.toBe("large-source-without-buffering")
    await expect(
      store.readToFile("regulations/source/missing.xml", join(scratch, "missing.xml"))
    ).rejects.toBeInstanceOf(ArtifactNotFoundError)
  })
})
