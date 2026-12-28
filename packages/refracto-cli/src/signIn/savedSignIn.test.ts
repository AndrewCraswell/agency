import { readdir, readFile, stat, utimes, writeFile } from "node:fs/promises"
import path from "node:path"
import { setTimeout as sleep } from "node:timers/promises"
import { describe, expect, it } from "vite-plus/test"
import { createKeyStore, prepareComputer } from "../fixtures/dashboard.ts"
import type { KeyStore } from "./keyStore.ts"
import { forgetSignIn, readSignIn, saveConnections, saveSignIn } from "./savedSignIn.ts"

const signIn = { address: "https://app.refracto.dev", token: "refracto_secret", endsAt: "2027-03-28T10:00:00.000Z" }

describe("savedSignIn", () => {
  it("keeps the token in a file that only the key of the system opens", async () => {
    const { file } = await prepareComputer()
    const { keys } = createKeyStore()

    expect(await saveSignIn(signIn, keys)).toBe("system")
    expect(await readFile(file, "utf8")).not.toContain("refracto_secret")
    expect(await readSignIn(keys)).toEqual(signIn)
    expect(await readSignIn(createKeyStore().keys)).toBeNull()
  })

  it("says so when there is no store, and lets only this person read the file", async () => {
    const { file } = await prepareComputer()
    const { keys } = createKeyStore({ isMissing: true })

    expect(await saveSignIn(signIn, keys)).toBe("file")
    expect(await readSignIn(keys)).toEqual(signIn)
    // Windows has no such numbers. There, the folder of the person is closed for others.
    expect((await stat(file)).mode.toString(8).slice(-3)).toBe(process.platform === "win32" ? "666" : "600")
  })

  it("asks to sign in again when the store stays locked", async () => {
    await prepareComputer()
    await saveSignIn(signIn, createKeyStore().keys)

    await expect(readSignIn(createKeyStore({ isMissing: true }).keys)).rejects.toMatchObject({ code: "signInNeeded" })
  })

  it("still knows who is signed in after two sign-ins at the same time", async () => {
    await prepareComputer()
    const { keys } = createKeyStore()
    const other = { ...signIn, token: "refracto_other" }

    // One saves its key first and its file last, around everything that the other one does.
    const slow: KeyStore = {
      ...keys,
      save: async (name, key) => {
        await keys.save(name, key)
        await saveSignIn(other, keys)
      }
    }

    await saveSignIn(signIn, slow)

    expect(await readSignIn(keys)).toEqual(signIn)
  })

  it("keeps no key of an earlier sign-in", async () => {
    await prepareComputer()
    const { keys, saved } = createKeyStore()
    await saveSignIn(signIn, keys)
    await saveSignIn(signIn, keys)

    expect(saved.size).toBe(1)
  })

  it("counts a broken file, another key, and no file as signed out", async () => {
    const { file } = await prepareComputer()
    const { keys, saved } = createKeyStore()

    expect(await readSignIn(keys)).toBeNull()

    await saveSignIn(signIn, keys)
    saved.set([...saved.keys()].join(""), Buffer.alloc(32).toString("base64"))
    expect(await readSignIn(keys)).toBeNull()

    await writeFile(file, "{")
    expect(await readSignIn(keys)).toBeNull()
  })

  it("forgets the token and the key", async () => {
    const { file } = await prepareComputer()
    const { keys, saved } = createKeyStore()
    await saveSignIn(signIn, keys)
    await forgetSignIn(keys)

    await expect(stat(file)).rejects.toThrow("ENOENT")
    expect(saved.size).toBe(0)
  })
})

describe("commands that change the sign-in at the same time", () => {
  const github = { "github.com": "sealed-1" }
  const other = { ...signIn, token: "refracto_other" }

  /** Saves a connection, and lets another command begin after it has read the file and before it writes. */
  async function saveConnectionDuring(begin: (keys: KeyStore) => Promise<object | string | void>) {
    const { file } = await prepareComputer()
    const { keys, saved } = createKeyStore()
    await saveSignIn(signIn, keys)
    let isDone: ReturnType<typeof begin> | undefined

    const watched: KeyStore = {
      ...keys,
      read: async (name) => {
        const key = await keys.read(name)
        isDone ??= begin(keys)
        await sleep(100)

        return key
      }
    }

    await saveConnections(signIn.token, github, watched)
    await isDone

    return { file, keys, saved }
  }

  it("keeps the sign-in of a login", async () => {
    const { keys, saved } = await saveConnectionDuring((store) => saveSignIn(other, store))

    expect(await readSignIn(keys)).toEqual(other)
    expect(saved.size).toBe(1)
  })

  it("brings nothing back after a logout", async () => {
    const { file, saved } = await saveConnectionDuring((store) => forgetSignIn(store))

    expect(await readdir(path.dirname(file))).toEqual([])
    expect(saved.size).toBe(0)
  })

  it("keeps the connections of both", async () => {
    const { keys } = await saveConnectionDuring((store) =>
      saveConnections(signIn.token, { "dev.azure.com": "sealed-2" }, store)
    )

    expect(await readSignIn(keys)).toEqual({ ...signIn, connections: { ...github, "dev.azure.com": "sealed-2" } })
  })

  it("goes on after a command that was killed in the middle", async () => {
    const { file } = await prepareComputer()
    const { keys } = createKeyStore()
    await saveSignIn(signIn, keys)
    const lock = `${file}.lock`
    await writeFile(lock, "the-killed-command")
    const longAgo = new Date(Date.now() - 60_000)
    await utimes(lock, longAgo, longAgo)

    // Several wait for it, and only one may clear it away.
    await Promise.all(
      Array.from({ length: 5 }, (_, index) => saveConnections(signIn.token, { [`host-${index}`]: "sealed" }, keys))
    )

    expect(Object.keys((await readSignIn(keys))?.connections ?? {})).toHaveLength(5)
    expect(await readdir(path.dirname(file))).toEqual([path.basename(file)])
  })
})
