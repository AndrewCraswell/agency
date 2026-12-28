import path from "node:path"
import { fileURLToPath } from "node:url"
import { fileExists } from "../adapters/files.ts"
import { createLocalSource } from "../review/local/createLocalSource.ts"
import { serveReview } from "../review/server.ts"
import { loadConfig } from "./config.ts"
import { STORYBOOK_DIR } from "./dataDir.ts"
import { openExternally } from "./openExternally.ts"
import { print, printJson } from "./output.ts"
import { readGitDetails, readGitUser } from "./processes.ts"
import { serveSavedStorybook } from "./savedStorybook.ts"

const APP_DIR = fileURLToPath(new URL("../../dist/web", import.meta.url))

export interface OpenFlags {
  port: number
  browser: boolean
  json?: boolean
}

/** Serves the review app until the person stops it. */
export async function openApp({ port, browser, json = false }: OpenFlags): Promise<void> {
  if (!(await fileExists(path.join(APP_DIR, "index.html")))) {
    throw new Error("The review app isn't built. Run `pnpm --filter @better-apps/refracto build` first.")
  }

  const projectDir = process.cwd()
  const config = await loadConfig(projectDir)
  const storybook = serveSavedStorybook(STORYBOOK_DIR)

  const source = createLocalSource({
    project: config.project,
    projectDir,
    configFile: config.configFile,
    blobs: config.blobs,
    records: config.records,
    readCheckout: () => readGitDetails(projectDir),
    me: await readGitUser(projectDir),
    findStorybook: ({ id }) => storybook.find(id)
  })

  const server = await serveReview({ source, appDir: APP_DIR, port })
  print(`Refracto is open at ${server.url}. Press Ctrl+C to stop it.`)

  if (json) {
    printJson({ url: server.url })
  }

  if (browser) {
    openExternally(server.url, () => print("No browser opened. Open the address yourself."))
  }
}
