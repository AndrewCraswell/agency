import { readFile, stat, writeFile } from "node:fs/promises"
import { describe, expect, it } from "vite-plus/test"
import { createKeyStore, prepareComputer } from "../fixtures/dashboard.ts"
import type { KeyStore } from "./keyStore.ts"
import { forgetSignIn, readSignIn, saveSignIn } from "./savedSignIn.ts"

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
