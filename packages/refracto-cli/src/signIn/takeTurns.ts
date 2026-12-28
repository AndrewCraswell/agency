import { randomUUID } from "node:crypto"
import { mkdir, readFile, rm, stat, writeFile } from "node:fs/promises"
import path from "node:path"
import { setTimeout as sleep } from "node:timers/promises"

const LOOKS_AGAIN_MS = 20

/** A turn takes milliseconds. After this long, the command that had it was killed. */
const LEFT_BEHIND_MS = 10_000

/** Long enough to outlast a lock that was left behind. */
const GIVES_UP_MS = 20_000

/** Windows also refuses for a moment while the last lock is being deleted. After this long, nobody may write in this folder. */
const REFUSES_MS = 1000

/**
 * Reads and writes a file while no other command does the same. Only for work with files. Something that
 * can wait for a person would look like a command that was killed.
 */
export async function takeTurns<Result>(file: string, work: () => Promise<Result>): Promise<Result> {
  const lock = `${file}.lock`
  const owner = randomUUID()
  await mkdir(path.dirname(file), { recursive: true, mode: 0o700 })
  await waitForTurn(lock, owner)

  try {
    return await work()
  } finally {
    // A computer that slept in between can have lost its turn to another command.
    if ((await readFile(lock, "utf8").catch(() => null)) === owner) {
      await rm(lock, { force: true })
    }
  }
}

async function waitForTurn(lock: string, owner: string): Promise<void> {
  const start = Date.now()

  while (true) {
    const problem = await create(lock, owner)

    if (!problem) {
      return
    }

    const isTaken = "code" in problem && problem.code === "EEXIST"

    if (Date.now() - start > (isTaken ? GIVES_UP_MS : REFUSES_MS)) {
      throw problem
    }

    await clearLeftBehind(lock)
    await sleep(LOOKS_AGAIN_MS)
  }
}

/** Returns what was in the way, and null when the file is new. */
const create = (file: string, text: string): Promise<Error | null> =>
  writeFile(file, text, { flag: "wx", mode: 0o600 }).then(
    () => null,
    (error: Error) => error
  )

/** Only one command at a time clears it away. Another one could otherwise delete the lock that comes right after it. */
async function clearLeftBehind(lock: string): Promise<void> {
  if (!(await isLeftBehind(lock))) {
    return
  }

  const clearing = `${lock}.clearing`

  if (await create(clearing, "")) {
    if (await isLeftBehind(clearing)) {
      await rm(clearing, { force: true })
    }

    return
  }

  try {
    if (await isLeftBehind(lock)) {
      await rm(lock, { force: true })
    }
  } finally {
    await rm(clearing, { force: true })
  }
}

async function isLeftBehind(file: string): Promise<boolean> {
  const { mtimeMs } = (await stat(file).catch(() => null)) ?? { mtimeMs: Number.POSITIVE_INFINITY }

  return Date.now() - mtimeMs > LEFT_BEHIND_MS
}
