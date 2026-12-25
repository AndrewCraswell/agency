import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"
import { onTestFinished } from "vite-plus/test"

/** Creates an empty folder that is deleted after the test. */
export async function createTemporaryFolder(): Promise<string> {
  const directory = await mkdtemp(path.join(tmpdir(), "refracto-"))
  onTestFinished(() => rm(directory, { recursive: true, force: true, maxRetries: 5 }))

  return directory
}
