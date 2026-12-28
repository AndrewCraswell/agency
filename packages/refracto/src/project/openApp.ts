import path from "node:path"
import { fileURLToPath } from "node:url"
import { fileExists } from "../adapters/files.ts"
import { createLocalSource } from "../review/local/createLocalSource.ts"
import { serveReview } from "../review/server.ts"
import { readChecks } from "./checksFile.ts"
import { loadConfig } from "./config.ts"
import { STORYBOOK_DIR } from "./dataDir.ts"
import { readGitDetails, readGitUser } from "./processes.ts"
import { serveSavedStorybook } from "./savedStorybook.ts"

const APP_DIR = fileURLToPath(new URL("../../dist/web", import.meta.url))

/** Serves the review app until the person stops it. Returns its address. */
export async function openApp(port: number): Promise<string> {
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
    readChecks: () => readChecks(projectDir),
    me: await readGitUser(projectDir),
    findStorybook: ({ id }) => storybook.find(id)
  })

  const { url } = await serveReview({ source, appDir: APP_DIR, port })

  return url
}
