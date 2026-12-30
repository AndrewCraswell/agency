import { randomUUID } from "node:crypto"
import { access, mkdir, rename, rm, writeFile } from "node:fs/promises"
import path from "node:path"
import { setTimeout } from "node:timers/promises"

/** How long to wait for another process to finish with a file. An update takes milliseconds. */
const LOCK_LIMIT_MS = 10_000
const LOCK_RETRY_MS = 50

/** What the system answers while another process holds the lock. Windows gives the last two while a lock is deleted. */
const LOCKED_CODES = new Set(["EEXIST", "EPERM", "EBUSY"])

/** Writes a file so that readers see all of it or none of it, even if the process stops halfway. */
export async function writeFileSafely(
  file: string,
  content: Uint8Array | string | AsyncIterable<string>
): Promise<void> {
  const temporary = `${file}.${randomUUID()}.tmp`
  await mkdir(path.dirname(file), { recursive: true })

  try {
    await writeFile(temporary, content)
    await rename(temporary, file)
  } catch (error) {
    await rm(temporary, { force: true })
    throw error
  }
}

/** Writes a file whose content never changes, unless it is already there. */
export async function writeFileOnce(file: string, content: Uint8Array): Promise<void> {
  if (await fileExists(file)) {
    return
  }

  try {
    await writeFileSafely(file, content)
  } catch (error) {
    // Windows refuses the second of two writes to the same file. The first one has the same bytes.
    if (!(await fileExists(file))) {
      throw error
    }
  }
}

/**
 * Reads and rewrites a file while no other process does the same. Like git's own locks, one that is left behind after a
 * crash has to be deleted by hand, because Refracto can't tell for certain that nobody uses it.
 */
export async function withFileLock<T>(file: string, update: () => Promise<T>): Promise<T> {
  const lock = `${file}.lock`
  await mkdir(path.dirname(file), { recursive: true })
  await takeLock(lock)

  try {
    return await update()
  } finally {
    await rm(lock, { force: true, maxRetries: 5 })
  }
}

async function takeLock(lock: string): Promise<void> {
  const startedAt = performance.now()

  for (;;) {
    try {
      await writeFile(lock, "", { flag: "wx" })

      return
    } catch (error) {
      const code = error instanceof Error && "code" in error ? String(error.code) : ""

      if (!LOCKED_CODES.has(code)) {
        throw error
      }

      if (performance.now() - startedAt > LOCK_LIMIT_MS) {
        throw code === "EEXIST"
          ? new Error(
              `Refracto is already saving approvals. If nothing else is running, delete ${lock}, then try again.`
            )
          : error
      }
    }

    await setTimeout(LOCK_RETRY_MS)
  }
}

export function isMissing<Input>(error: Input): boolean {
  return error instanceof Error && "code" in error && error.code === "ENOENT"
}

export function fileExists(file: string): Promise<boolean> {
  return access(file).then(
    () => true,
    () => false
  )
}
