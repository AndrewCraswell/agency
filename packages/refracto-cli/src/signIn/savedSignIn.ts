import { createCipheriv, createDecipheriv, randomBytes, randomUUID } from "node:crypto"
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises"
import { homedir } from "node:os"
import path from "node:path"
import { CommandError } from "@better-apps/refracto/commandError"
import { z } from "zod"
import type { KeyStore } from "./keyStore.ts"

const signInSchema = z.object({
  /** The dashboard, such as `https://app.refracto.dev`. */
  address: z.string(),
  token: z.string(),
  endsAt: z.string()
})

const fileSchema = z.union([
  z.object({
    sealed: z.string(),
    /** The name of the key that opens it. */
    key: z.string()
  }),
  z.object({ open: signInSchema })
])

export type SavedSignIn = z.infer<typeof signInSchema>

type SignInFile = z.infer<typeof fileSchema>

/** `system` is the store of the system. `file` is a file that only this person can read, because there is no such store. */
export type SignInPlace = "system" | "file"

const CIPHER = "aes-256-gcm"
const KEY_BYTES = 32
const NONCE_BYTES = 12
const TAG_BYTES = 16

/** Where the sign-in is. The same for every project of this person. */
export function findSignInFile(): string {
  const { LOCALAPPDATA, XDG_CONFIG_HOME } = process.env
  const local = process.platform === "win32" ? LOCALAPPDATA : undefined

  return path.join(XDG_CONFIG_HOME || local || path.join(homedir(), ".config"), "refracto", "sign-in.json")
}

/**
 * Keeps the sign-in in a file that only a key from the store of the system opens. The store has no room for more than a key
 * on Windows. Each sign-in has its own key, so two at the same time can't leave a file that the other one's key closed.
 */
export async function saveSignIn(signIn: SavedSignIn, keys: KeyStore): Promise<SignInPlace> {
  const before = await readSignInFile()
  const name = `sign-in-${randomUUID()}`
  const key = randomBytes(KEY_BYTES)

  const isKept = await keys.save(name, key.toString("base64")).then(
    () => true,
    () => false
  )

  await writeFileForOwner(
    findSignInFile(),
    JSON.stringify(isKept ? { sealed: seal(signIn, key), key: name } : { open: signIn })
  )

  await removeKey(before, keys)

  return isKept ? "system" : "file"
}

/** Returns null when nobody is signed in. */
export async function readSignIn(keys: KeyStore): Promise<SavedSignIn | null> {
  const file = await readSignInFile()

  if (!file) {
    return null
  }

  if ("open" in file) {
    return file.open
  }

  const key = await keys.read(file.key).catch(() => {
    throw new CommandError("Your sign-in is locked. Unlock the passwords of this computer, or sign in again.", {
      code: "signInNeeded",
      next: "refracto login",
      nextReason: "Sign in again"
    })
  })

  return key === null ? null : unseal(file.sealed, Buffer.from(key, "base64"))
}

export async function forgetSignIn(keys: KeyStore): Promise<void> {
  const before = await readSignInFile()
  await rm(findSignInFile(), { force: true })
  await removeKey(before, keys)
}

async function readSignInFile(): Promise<SignInFile | null> {
  const text = await readFile(findSignInFile(), "utf8").catch(() => null)

  return fileSchema.safeParse(parse(text)).data ?? null
}

/** Removes the key of a file that is gone. If that fails, the key opens nothing. */
async function removeKey(file: SignInFile | null, keys: KeyStore): Promise<void> {
  if (file && "key" in file) {
    await keys.remove(file.key).catch(() => null)
  }
}

function seal(signIn: SavedSignIn, key: Buffer): string {
  const nonce = randomBytes(NONCE_BYTES)
  const cipher = createCipheriv(CIPHER, key, nonce)
  const text = Buffer.concat([cipher.update(JSON.stringify(signIn), "utf8"), cipher.final()])

  return Buffer.concat([nonce, cipher.getAuthTag(), text]).toString("base64")
}

/** Returns null for a file that another key closed. */
function unseal(sealed: string, key: Buffer): SavedSignIn | null {
  const bytes = Buffer.from(sealed, "base64")
  const textStart = NONCE_BYTES + TAG_BYTES

  try {
    const decipher = createDecipheriv(CIPHER, key, bytes.subarray(0, NONCE_BYTES), { authTagLength: TAG_BYTES })
    decipher.setAuthTag(bytes.subarray(NONCE_BYTES, textStart))
    const text = Buffer.concat([decipher.update(bytes.subarray(textStart)), decipher.final()]).toString("utf8")

    return signInSchema.safeParse(JSON.parse(text)).data ?? null
  } catch {
    return null
  }
}

/** Nobody else can read the file, not even while it's written. */
async function writeFileForOwner(file: string, text: string): Promise<void> {
  const unfinished = `${file}.${process.pid}.new`
  await mkdir(path.dirname(file), { recursive: true, mode: 0o700 })
  await writeFile(unfinished, text, { mode: 0o600 })
  await rename(unfinished, file)
}

function parse(text: string | null): object | null {
  try {
    return JSON.parse(text ?? "null")
  } catch {
    return null
  }
}
